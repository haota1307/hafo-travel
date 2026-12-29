import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { json } from "node:stream/consumers";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "two tabs share updates without duplicate or historical toasts",
  { skip: !playwrightModule },
  async (t) => {
    const userId = randomUUID();
    const items = [];
    const streams = new Set();
    const signal = (name, data = {}) => {
      for (const stream of streams) {
        stream.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    function create(type = "PASSWORD_CHANGED") {
      const item = {
        id: randomUUID(),
        type,
        priority: "NORMAL",
        occurredAt: new Date().toISOString(),
        readAt: null,
        target: { kind: "ACCOUNT", id: userId },
        data: {},
      };
      items.unshift(item);

      return item.id;
    }

    create("GOOGLE_LINKED");
    let preferences = {
      toast: true,
      sound: false,
      newInquiries: true,
      newBookings: true,
      reminders: true,
    };
    let rejectSave = false;
    const bff = createServer(async (request, response) => {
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
      } else if (request.url === "/notifications/events") {
        response.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
        });
        streams.add(response);
        response.on("close", () => streams.delete(response));
        response.write(`event: ready\ndata: ${JSON.stringify({ userId })}\n\n`);

        return;
      } else if (request.url === "/notifications/preferences") {
        if (request.method === "PUT" && !rejectSave) {
          preferences = await json(request);
          signal("notifications-changed");
        }

        data = request.method === "PUT" && rejectSave ? null : preferences;
      } else if (
        request.url.startsWith("/notifications") &&
        request.method === "GET"
      ) {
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
        data = { unreadCount: items.filter((item) => !item.readAt).length };
        signal("notifications-changed");
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const context = await browser.newContext();
    let sounds = 0;
    await context.exposeBinding("heardNotification", () => {
      sounds++;
    });
    await context.addInitScript(() => {
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.heardNotification();

        return start.apply(this, args);
      };
    });
    await context.addCookies([
      { name: "session_access", value: "test.customer.token", url: origin },
    ]);

    const tabs = [await context.newPage(), await context.newPage()];
    const bell = (page, count) =>
      page.getByRole("button", {
        name: "Notifications, " + count + " unread",
        exact: true,
      });
    const toasts = (page) => page.locator('[data-slot="toast"]');
    const countToasts = async () =>
      (await Promise.all(tabs.map((page) => toasts(page).count()))).reduce(
        (a, b) => a + b,
        0,
      );

    for (const tab of tabs) {
      tab.setDefaultTimeout(60000);
      await Promise.all([
        tab.waitForResponse("**/api/backend/notifications/events", {
          timeout: 120000,
        }),
        tab.goto(origin + "/en/account", {
          timeout: 120000,
          waitUntil: "domcontentloaded",
        }),
      ]);
      await bell(tab, 1).waitFor();
    }

    assert.equal(await countToasts(), 0);
    signal("notifications-changed", { createdId: create() });
    await Promise.all(tabs.map((page) => bell(page, 2).waitFor()));
    await Promise.any(
      tabs.map((page) =>
        toasts(page).getByText("Password changed").waitFor({ timeout: 6000 }),
      ),
    );
    assert.equal(await countToasts(), 1);
    await Promise.all(
      tabs.map((page) =>
        toasts(page).waitFor({ state: "detached", timeout: 8000 }),
      ),
    );

    signal("notifications-changed", { createdId: create() });
    await Promise.all(tabs.map((page) => bell(page, 3).waitFor()));
    const active = await Promise.any(
      tabs.map(async (page) => {
        await toasts(page)
          .getByText("Password changed")
          .waitFor({ timeout: 6000 });

        return page;
      }),
    );
    await toasts(active).getByRole("button", { name: "View details" }).click();
    await Promise.all(tabs.map((page) => bell(page, 2).waitFor()));
    await toasts(active).waitFor({ state: "detached" });

    signal("unavailable");
    create();
    await Promise.all(
      tabs.map((page) => bell(page, 3).waitFor({ timeout: 40000 })),
    );
    assert.equal(await countToasts(), 0);
    create();
    signal("ready", { userId });
    await Promise.all(tabs.map((page) => bell(page, 4).waitFor()));
    assert.equal(await countToasts(), 0);
    assert.equal(sounds, 0);

    await active.goto(origin + "/en/account/notifications", {
      waitUntil: "domcontentloaded",
    });
    const settings = active.getByRole("button", {
      name: "Notification settings",
      exact: true,
    });
    const dialog = active.getByRole("dialog", {
      name: "Notification settings",
      exact: true,
    });
    const sound = dialog.getByRole("switch", { name: "Sound" });
    const notices = dialog.getByRole("switch", {
      name: "Pop-up notifications",
    });
    const save = dialog.getByRole("button", { name: "Save", exact: true });
    await bell(active, 4).waitFor();
    await settings.click();
    assert.equal(await sound.getAttribute("aria-checked"), "false");
    await sound.click();
    await save.click();
    await dialog.waitFor({ state: "detached" });
    signal("notifications-changed", { createdId: create() });
    const updated = Promise.all(tabs.map((page) => bell(page, 5).waitFor()));
    const alerted = await Promise.any(
      tabs.map(async (page) => {
        await toasts(page).waitFor({ timeout: 6000 });

        return page;
      }),
    );
    await toasts(alerted).hover();
    await toasts(alerted).getByRole("button", { name: "Close toast" }).click();
    await toasts(alerted).waitFor({ state: "detached" });
    await updated;
    assert.equal(sounds, 1);

    await settings.click();
    await notices.click();
    rejectSave = true;
    await save.click();
    await active.getByText("Could not save notification settings.").waitFor();
    assert.equal(await notices.getAttribute("aria-checked"), "true");
    rejectSave = false;
    await notices.click();
    await sound.click();
    await save.click();
    await dialog.waitFor({ state: "detached" });
    await active.reload();
    await bell(active, 5).waitFor();
    await settings.click();
    assert.equal(await notices.getAttribute("aria-checked"), "false");
    assert.equal(await sound.getAttribute("aria-checked"), "false");
    await active.keyboard.press("Escape");
    signal("notifications-changed", { createdId: create() });
    await Promise.all(tabs.map((page) => bell(page, 6).waitFor()));
    assert.equal(sounds, 1);
    assert.equal(await countToasts(), 0);

    await active.goto(origin + "/en/account", {
      waitUntil: "domcontentloaded",
    });
    await bell(active, 6).waitFor();
    await active.getByRole("button", { name: "Sign out", exact: true }).click();
    await Promise.all(
      tabs.map((page) => bell(page, 6).waitFor({ state: "detached" })),
    );

    await context.close();
  },
);
