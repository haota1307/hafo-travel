import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "the bell shows account security events in both locales and opens the signed-in profile",
  { skip: !playwrightModule },
  async (t) => {
    const userId = randomUUID();
    const items = ["GOOGLE_LINKED", "PASSWORD_CHANGED"].map((type) => ({
      id: randomUUID(),
      type,
      priority: "NORMAL",
      occurredAt: "2030-01-02T01:00:00.000Z",
      readAt: null,
      target: { kind: "ACCOUNT", id: userId },
      data: {},
    }));
    const bff = createServer((request, response) => {
      let data = null;

      if (request.url === "/user/me") {
        data = {
          permissions: [],
          user: {
            userId,
            email: "customer@example.com",
            fullName: "An Nguyen",
            roles: [{ id: "customer", name: "client" }],
          },
        };
      } else if (request.url === "/notifications") {
        data = {
          items,
          total: items.length,
          unreadCount: items.filter((item) => !item.readAt).length,
        };
      } else if (request.url.startsWith("/account/bookings?")) {
        data = { items: [] };
      } else if (
        request.method === "PATCH" &&
        request.url === `/notifications/${items[0].id}/read`
      ) {
        items[0].readAt = "2030-01-02T02:00:00.000Z";
        data = { unreadCount: 1 };
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.addCookies([
      { name: "session_access", value: "test.customer.token", url: origin },
    ]);
    const page = await context.newPage();

    await page.goto(origin + "/vi/account?bookings=all", {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: /Thông báo.*2/ }).click();
    const panel = page.getByRole("dialog", { name: "Thông báo" });
    await panel.getByText("Mật khẩu đã thay đổi").waitFor();
    await panel.getByText("Đã liên kết tài khoản Google").waitFor();
    await page.goto(origin + "/en/account?bookings=all", {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: /Notifications.*2 unread/ }).click();
    const english = page.getByRole("dialog", { name: "Notifications" });
    await english.getByText("Password changed").waitFor();
    await english
      .getByRole("button", { name: /^Google account linked/ })
      .click();
    await page.waitForURL(origin + "/en/account");
    assert.ok(items[0].readAt);
    assert.equal(items[1].readAt, null);
  },
);
