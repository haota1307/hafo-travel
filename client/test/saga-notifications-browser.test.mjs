import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const base = process.env.SAGA_ALERT_BFF;

test(
  "only the handler's bell receives the live Saga alert",
  { skip: !(playwrightModule && base) },
  async (t) => {
    const access = JSON.parse(process.env.SAGA_ALERT_ACCESS);
    const proxy = createServer(async (request, response) => {
      const userId = request.headers.authorization?.split(".")[1];
      let status = 200;
      let data = null;

      if (request.url === "/user/me") {
        data = {
          permissions: access[userId],
          user: {
            userId,
            email: userId + "@example.test",
            fullName: userId,
            roles: [{ id: userId, name: userId }],
          },
        };
      } else if (
        request.url.startsWith("/notifications") ||
        request.url.startsWith("/sagas")
      ) {
        const body = await buffer(request);
        const result = await fetch(base + request.url, {
          method: request.method,
          headers: {
            "Content-Type": "application/json",
            "x-test-actor": userId,
          },
          body: body.length ? body : undefined,
        });

        if (request.url === "/notifications/events") {
          response.writeHead(result.status, {
            "Content-Type": "text/event-stream",
          });
          const stream = Readable.fromWeb(result.body);
          response.once("close", () => stream.destroy());
          stream.pipe(response);

          return;
        }

        status = result.status;
        data = await result.json();
      }

      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: status, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(proxy, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const url = origin + "/en/dashboard/sagas";

    async function open(actor) {
      const context = await browser.newContext();

      await context.addCookies([
        {
          name: "session_access",
          value: "test." + actor + ".token",
          url: origin,
        },
      ]);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.addInitScript(() => {
        window.events = [];
        window.EventSource = class extends EventSource {
          constructor(...args) {
            super(...args);

            for (const type of ["ready", "notifications-changed"]) {
              this.addEventListener(type, (event) =>
                window.events.push(event.type),
              );
            }
          }
        };
      });
      await page.goto(url, { timeout: 120000, waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () => window.events.includes("ready"),
        undefined,
        { timeout: 60000 },
      );
      await page
        .getByRole("button", { name: "Notifications", exact: true })
        .waitFor();

      return page;
    }

    const reader = await open("reader");
    const handler = await open("resolve");
    const checkout = async () =>
      (await fetch(base + "/fixture/checkout", { method: "POST" })).json();
    const { id } = await checkout();
    const bell = handler.getByRole("button", {
      name: "Notifications, 1 unread",
      exact: true,
    });
    await bell.click();
    const alert = handler.getByRole("button", {
      name: /Saga needs intervention.*Verify/,
    });
    await alert.click();
    await handler.waitForURL(url + "?record=" + id);
    const sheet = handler.getByRole("dialog", { name: /Booking checkout/ });
    await sheet.getByText(id, { exact: true }).waitFor();
    await sheet.getByRole("button", { name: "Verify with Payment" }).waitFor();
    assert.equal(
      await handler.evaluate(() =>
        window.events.includes("notifications-changed"),
      ),
      true,
    );
    assert.equal(
      await reader.evaluate(() =>
        window.events.includes("notifications-changed"),
      ),
      false,
    );
    await handler.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });

    const next = await checkout();
    await bell.click();
    const stale = alert.filter({ hasText: next.id });
    await stale.waitFor();
    await fetch(base + "/fixture/revoke", { method: "POST" });
    const denied = handler.waitForResponse("**/sagas/" + next.id);
    await stale.click();
    assert.equal((await denied).status(), 403);
    assert.equal(
      await handler
        .getByRole("button", { name: "Verify with Payment" })
        .count(),
      0,
    );
  },
);
