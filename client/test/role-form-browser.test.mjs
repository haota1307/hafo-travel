import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff can keep editing a role, correct invalid fields and retry after a failed save",
  { skip: !playwrightModule },
  async (t) => {
    const writes = [];
    const roles = [];
    const bff = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://localhost");
      let data = null;
      let statusCode = 200;

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/roles",
            "role.get_all",
            "role.create",
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (pathname === "/role" && request.method === "POST") {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        const values = JSON.parse(body);
        writes.push(values);

        if (writes.length === 1) {
          statusCode = 500;
        } else {
          const now = new Date().toISOString();
          data = {
            ...values,
            id: "1234567890abcdef12345678",
            createdAt: now,
            updatedAt: now,
          };
          roles.push(data);
        }
      } else if (pathname === "/role") {
        data = roles;
      }

      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message: "Role", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.addCookies([
      { name: "session_access", value: "test.staff-a.token", url: origin },
    ]);
    const page = await context.newPage();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const sheet = page.getByRole("dialog", { name: "Add role" });
    const code = sheet.locator('input[name="name"]');

    const loaded = page.waitForResponse(
      (response) => new URL(response.url()).pathname.endsWith("/backend/role"),
      { timeout: 150000 },
    );
    await page.goto(origin + "/en/dashboard/roles", {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await loaded;
    await button("Add role").click({ timeout: 90000 });
    page.setDefaultTimeout(10000);
    await code.waitFor();
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });

    await button("Add role").click();
    await code.fill("Invalid code");
    assert.equal(
      await page.evaluate(
        () =>
          !window.dispatchEvent(
            new Event("beforeunload", { cancelable: true }),
          ),
      ),
      true,
    );
    await code.press("Enter");
    await sheet.locator('input[name="name"][aria-invalid="true"]').waitFor();
    assert.equal(writes.length, 0);
    await page.keyboard.press("Escape");
    await button("Keep editing").click();
    assert.equal(await code.inputValue(), "Invalid code");

    await code.fill("staff_test");
    await sheet.locator('input[name="displayNameVi"]').fill("Nhan vien");
    await sheet.locator('input[name="displayNameEn"]').fill("Test Staff");
    await code.press("Enter");
    await page
      .getByText("The request could not be completed. Try again.")
      .first()
      .waitFor();
    assert.equal(await code.inputValue(), "staff_test");
    await code.press("Enter");
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(writes[0], {
      name: "staff_test",
      displayNameVi: "Nhan vien",
      displayNameEn: "Test Staff",
      description: "",
      permissions: [],
    });
    assert.deepEqual(writes, [writes[0], writes[0]]);
  },
);
