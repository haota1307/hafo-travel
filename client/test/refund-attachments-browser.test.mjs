import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { formatDateTime } from "../lib/format-date-time.ts";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const bff = process.env.REFUND_BROWSER_BFF;
const receipt = process.env.REFUND_BROWSER_RECEIPT;
const reader = ["UI:dashboard/refunds", "refund.read"];
const roles = {
  reader,
  editor: [...reader, "refund.create"],
  manager: [...reader, "refund.void"],
  denied: ["UI:dashboard/refunds"],
  customer: [],
};
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC",
  "base64",
);

test(
  "staff can add and retry a receipt file and readers can open it after void",
  {
    skip: !(playwrightModule && bff && receipt),
  },
  async (t) => {
    const refund = JSON.parse(receipt);
    const path = `/payments/refunds/${refund.refundId}`;
    const server = createServer(async (request, response) => {
      const role = request.headers.authorization?.split(".")[1];
      const permissions = roles[role] ?? [];
      const userId = `receipt-${role}`;

      if (request.url === "/user/me" || request.url === "/site-settings") {
        const data =
          request.url === "/site-settings"
            ? null
            : {
                permissions:
                  role === "customer" ? [] : ["UI:dashboard", ...permissions],
                user: {
                  userId,
                  email: `${userId}@example.test`,
                  fullName: userId,
                  roles: [
                    { id: role, name: role === "customer" ? "client" : role },
                  ],
                },
              };
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));

        return;
      }

      const chunks = [];

      for await (const chunk of request) {
        chunks.push(chunk);
      }

      const headers = new Headers({
        "x-test-only": permissions.join(",") || "none",
        "x-test-actor": userId,
      });

      if (role === "customer") {
        headers.set("x-test-customer", "1");
      }

      for (const name of ["content-type", "x-filename"]) {
        if (request.headers[name]) {
          headers.set(name, request.headers[name]);
        }
      }

      const result = await fetch(`${bff}${request.url}`, {
        method: request.method,
        headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const responseHeaders = {};

      for (const name of [
        "content-type",
        "content-disposition",
        "cache-control",
      ]) {
        const value = result.headers.get(name);

        if (value) {
          responseHeaders[name] = value;
        }
      }

      response.writeHead(result.status, responseHeaders);
      response.end(Buffer.from(await result.arrayBuffer()));
    });

    const origin = await startNext(t, await listen(server, t));
    const { chromium } = require(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    async function open(role) {
      const context = await browser.newContext();
      await context.addCookies([
        { name: "session_access", value: `test.${role}.token`, url: origin },
      ]);
      const page = await context.newPage();
      const detail = await page.request.get(
        `${origin}/api/backend${path}?locale=en`,
        {
          timeout: 120_000,
        },
      );
      const denied = role === "denied" || role === "customer";

      assert.equal(detail.status(), denied ? 403 : 200);

      await page.goto(
        `${origin}/en/dashboard/refunds?record=${refund.refundId}`,
        {
          timeout: 120_000,
          waitUntil: "domcontentloaded",
        },
      );
      const details = page.getByRole("dialog", { name: refund.code });

      if (denied) {
        assert.equal(await details.count(), 0);

        return { page };
      }

      await details.waitFor();

      async function menu() {
        if (await details.isVisible()) {
          await page.keyboard.press("Escape");
          await details.waitFor({ state: "hidden" });
        }

        await page
          .getByRole("button", {
            name: "Actions for " + refund.code,
            exact: true,
          })
          .click();
      }

      async function view() {
        await page
          .getByRole("button", {
            name: refund.code + " " + refund.bookingCode,
            exact: true,
          })
          .click();
        await details.waitFor();
      }

      return { page, details, menu, view };
    }

    const editor = await open("editor");
    await editor.menu();
    const add = editor.page.getByRole("menuitem", {
      name: "Add supporting documents",
    });
    assert.equal(
      await editor.page
        .getByRole("menuitem", { name: "Void refund record" })
        .count(),
      0,
    );
    await add.click();
    const upload = editor.page.getByRole("dialog", {
      name: "Add supporting documents",
    });

    const uploadPattern = `**${path}/attachments/upload?*`;
    await editor.page.route(
      uploadPattern,
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
    const file = {
      name: "refund-proof.png",
      mimeType: "image/png",
      buffer: png,
    };
    const picker = upload.getByLabel("Supporting documents");
    await picker.setInputFiles(file);
    await upload
      .getByText("This file could not be uploaded. Retry or remove it.")
      .waitFor();
    const save = upload.getByRole("button", {
      name: "Save supporting documents",
    });
    assert.equal(await save.isEnabled(), false);

    await upload.getByRole("button", { name: "Retry", exact: true }).click();
    const saved = editor.page.waitForResponse(
      (response) =>
        response.url().endsWith(`${path}/attachments`) &&
        response.request().method() === "POST",
    );
    await save.click();
    const result = await saved;
    assert.equal(result.status(), 200, await result.text());
    const updated = await result.json();
    const { uploadedAt, uploadedBy } = updated.attachments[0];
    assert.equal(uploadedBy, "receipt-editor");
    assert.deepEqual({ ...updated, attachments: [] }, refund);
    await upload.waitFor({ state: "hidden" });
    await editor.view();
    const entry = editor.details
      .locator("tbody tr")
      .filter({ hasText: file.name });
    await entry.getByText(uploadedBy, { exact: true }).waitFor();
    await entry
      .getByText(formatDateTime(uploadedAt), { exact: true })
      .waitFor();
    await entry.locator("img").evaluate((image) => image.decode());
    const actions = entry.getByRole("button", {
      name: "Actions for " + file.name,
    });
    await actions.click();
    await editor.page
      .getByRole("menuitem", { name: "Delete", exact: true })
      .click();
    const removal = editor.page.getByRole("dialog", {
      name: "Delete supporting document",
    });
    await removal.getByText(file.name, { exact: true }).waitFor();
    await removal.getByRole("button", { name: "Cancel" }).click();
    await actions.click();
    await editor.page
      .getByRole("menuitem", { name: "Delete", exact: true })
      .click();
    const deleted = editor.page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" &&
        response
          .url()
          .endsWith(path + "/attachments/" + updated.attachments[0].mediaId),
    );
    await removal.getByRole("button", { name: "Delete", exact: true }).click();
    assert.equal((await deleted).status(), 200);
    await entry.waitFor({ state: "hidden" });
    await editor.menu();
    await add.click();
    await picker.setInputFiles(file);
    await save.click();
    await upload.waitFor({ state: "hidden" });
    await editor.view();
    await entry.waitFor();

    const viewer = await open("reader");
    const fileMenu = viewer.details.getByRole("button", {
      name: "Actions for " + file.name,
    });
    await fileMenu.click();
    const preview = viewer.page.getByRole("menuitem", { name: "Preview" });
    await preview.waitFor();
    assert.equal(
      await viewer.page
        .getByRole("menuitem", { name: "Delete", exact: true })
        .count(),
      0,
    );
    await preview.click();
    const image = viewer.page.getByRole("dialog", { name: file.name });
    await image
      .getByRole("img", { name: file.name })
      .evaluate((node) => node.decode());
    const previewUrl = await image.locator("img").evaluate((node) => node.src);

    for (const role of ["denied", "customer"]) {
      const { page } = await open(role);
      const response = await page.request.get(previewUrl + "?download=1");

      assert.equal(response.status(), 403);
      assert.equal(await page.getByText(file.name).count(), 0);
      await page.close();
    }

    await viewer.page.keyboard.press("Escape");
    await image.waitFor({ state: "hidden" });

    const manager = await open("manager");
    await manager.menu();
    await manager.page
      .getByRole("menuitem", { name: "Void refund record" })
      .click();
    const confirm = manager.page.getByRole("dialog", {
      name: "Void refund record",
    });
    await confirm.getByRole("textbox").fill("Wrong receipt");
    await confirm.getByRole("button", { name: "Void refund record" }).click();
    await confirm.waitFor({ state: "hidden" });
    await manager.view();
    await manager.details.getByText("Voided", { exact: true }).waitFor();

    await viewer.page.reload({ waitUntil: "domcontentloaded" });
    await viewer.details.getByText("Voided", { exact: true }).waitFor();
    await fileMenu.click();
    const downloaded = viewer.page.waitForEvent("download");
    await viewer.page.getByRole("menuitem", { name: "Download" }).click();
    const download = await downloaded;
    assert.equal(download.suggestedFilename(), file.name);
    assert.deepEqual(await readFile(await download.path()), png);

    await editor.page.reload({ waitUntil: "domcontentloaded" });
    await editor.details.getByText("Voided", { exact: true }).waitFor();
    await actions.click();
    await editor.page.getByRole("menuitem", { name: "Preview" }).waitFor();
    assert.equal(
      await editor.page
        .getByRole("menuitem", { name: "Delete", exact: true })
        .count(),
      0,
    );
    await editor.page.keyboard.press("Escape");
    await editor.menu();
    await editor.page.getByRole("menuitem", { name: "Details" }).waitFor();
    assert.equal(await add.count(), 0);
  },
);
