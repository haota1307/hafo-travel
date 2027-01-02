import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "customer and dashboard bells share the filtered notification history",
  { skip: !playwrightModule },
  async (t) => {
    const notices = Array.from({ length: 101 }, (_, index) => ({
      id: randomUUID(),
      type: "BOOKING_HELD",
      priority: ["NORMAL", "ATTENTION", "URGENT"][index % 3],
      occurredAt: new Date(Date.UTC(2030, 0, 2, 18 - index)).toISOString(),
      readAt: index === 0 ? "2030-01-02T19:00:00.000Z" : null,
      target: { kind: "CUSTOMER_BOOKING", id: randomUUID() },
      data: {
        bookingCode: "DT-" + (index + 1),
        holdExpiresAt: "2030-01-02T19:00:00.000Z",
      },
    }));
    let staff = false;
    let failure = false;
    let size = 0;
    const writes = [];

    const bff = createServer((request, response) => {
      const { pathname, searchParams } = new URL(
        request.url,
        "http://localhost",
      );
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions: staff
            ? ["UI:dashboard/inquiries", "inquiry.get_all"]
            : [],
          user: {
            userId: staff ? "staff-a" : "customer-a",
            email: "user@example.test",
            fullName: "An Nguyen",
            roles: staff
              ? [{ id: "staff", name: "staff" }]
              : [{ id: "customer", name: "client" }],
          },
        };
      } else if (pathname === "/notifications") {
        const page = Number(searchParams.get("page") ?? 1);
        const inbox = notices.slice(0, size).filter((item) => !item.deleted);
        const items = inbox.filter(
          (item) =>
            (!searchParams.has("type") ||
              item.type === searchParams.get("type")) &&
            (searchParams.get("status") !== "unread" || !item.readAt),
        );

        if (!failure) {
          data = {
            items: items.slice((page - 1) * 10, page * 10),
            total: items.length,
            unreadCount: inbox.filter((item) => !item.readAt).length,
          };
        }
      } else if (request.method === "PATCH" || request.method === "DELETE") {
        writes.push(pathname);
        const selected = notices.find((item) => pathname.includes(item.id));

        if (!failure) {
          if (request.method === "DELETE") {
            for (const item of notices) {
              if (selected ? selected === item : item.readAt) {
                item.deleted = true;
              }
            }
          } else if (selected) {
            selected.readAt = selected.readAt ? null : new Date().toISOString();
          } else {
            for (const item of notices) {
              item.readAt = new Date().toISOString();
            }
          }

          data = {
            unreadCount: notices.filter((item) => !item.deleted && !item.readAt)
              .length,
          };
        }
      } else if (pathname === "/account/bookings") {
        data = { items: [] };
      } else if (pathname === "/inquiries") {
        data = { items: [], total: 0 };
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });

    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    for (const area of ["account", "dashboard"]) {
      staff = area === "dashboard";
      size = 0;
      const context = await browser.newContext({
        viewport: { width: 360, height: 740 },
      });
      await context.addCookies([
        {
          name: "session_access",
          value: staff ? "test.staff-a.token" : "test.customer-a.token",
          url: origin,
        },
        { name: "dashboard-theme", value: "dark", url: origin },
      ]);

      const page = await context.newPage();
      page.setDefaultTimeout(60000);
      const path = staff ? "/en/dashboard/inquiries" : "/en/account";
      await Promise.all([
        page.waitForResponse("**/api/backend/notifications", {
          timeout: 120000,
        }),
        page.goto(origin + path, {
          timeout: 120000,
          waitUntil: "domcontentloaded",
        }),
      ]);

      const bell = page.getByRole("button", { name: /^Notifications/ });
      const panel = page.getByRole("dialog", { name: "Notifications" });
      await bell.click();
      await panel.getByText("You have no notifications yet.").waitFor();
      assert.equal(await bell.textContent(), "");

      await page.keyboard.press("Escape");
      size = 11;
      await bell.click();
      await panel.getByText("Booking DT-1 is on hold").waitFor();
      assert.equal(await bell.textContent(), "10");
      assert.equal(await panel.getByRole("listitem").count(), 10);
      assert.equal((await panel.getByRole("heading").count()) >= 2, true);

      await page.keyboard.press("Escape");
      size = 101;
      await bell.click();
      await bell.getByText("99+").waitFor();
      await panel.getByRole("tab", { name: "Unread" }).click();
      await panel.getByText("Booking DT-11 is on hold").waitFor();
      assert.equal(await panel.getByText("Booking DT-1 is on hold").count(), 0);
      assert.equal(await panel.getByRole("listitem").count(), 10);

      const colors = new Set();

      for (const label of ["Normal", "Needs attention", "Important"]) {
        const icon = panel
          .getByRole("img", { name: label, exact: true })
          .first();
        await icon.waitFor();
        colors.add(
          await icon.evaluate((el) => getComputedStyle(el).backgroundColor),
        );
        assert.equal(await panel.getByText(label, { exact: true }).count(), 0);
      }

      assert.equal(colors.size, 3);

      const tooltip = page.locator('[data-slot="tooltip-content"]');
      const sentAt = panel.locator("time").first();
      await sentAt.hover();
      await tooltip.filter({ hasText: "00:00 03/01/2030" }).waitFor();

      const priority = panel.getByRole("img", { name: "Important" }).first();
      await priority.hover();
      assert.equal(await priority.getAttribute("title"), null);
      await tooltip.filter({ hasText: "Important" }).waitFor();

      assert.deepEqual(writes, []);

      const viewAll = panel.getByRole("link", {
        name: "View all notifications",
      });
      await viewAll.hover();
      assert.equal(
        await viewAll.evaluate((el) => getComputedStyle(el).textDecorationLine),
        "none",
      );
      await viewAll.click();
      await page.waitForURL(origin + "/en/" + area + "/notifications");
      await page
        .getByRole("heading", { name: "Notifications", exact: true })
        .waitFor();
      await page.getByText("Booking DT-1 is on hold").waitFor();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );

      if (staff) {
        await page.locator(".dashboard-scope.dark h1").waitFor();
        const table = page.getByRole("table");
        const content = table.getByRole("columnheader", { name: "Content" });

        await content.waitFor();
        await content.hover();
        const title = table
          .getByRole("button")
          .filter({ hasText: "Booking DT-1 is on hold" });
        const initialColor = await title.evaluate(
          (el) => getComputedStyle(el).color,
        );
        await title.hover();
        assert.notEqual(
          await title.evaluate((el) => getComputedStyle(el).color),
          initialColor,
        );
        assert.equal(
          await title.evaluate((el) => getComputedStyle(el).textDecorationLine),
          "none",
        );
        await table.getByRole("img", { name: "Normal" }).first().hover();
        await tooltip.filter({ hasText: "Normal" }).waitFor();
        await table
          .getByRole("columnheader", { name: "Date received" })
          .waitFor();
        await table
          .getByRole("columnheader", { name: "Read status" })
          .waitFor();
        assert.equal(await table.getByRole("row").count(), 11);
        await page.getByRole("button", { name: "View", exact: true }).click();
        const toggle = page.getByRole("menuitemcheckbox", { name: "Content" });

        await toggle.click();
        await content.waitFor({ state: "hidden" });
        await toggle.click();
        await content.waitFor();
        await page.keyboard.press("Escape");
      } else {
        assert.equal(await page.getByRole("table").count(), 0);
      }

      await page.getByRole("button", { name: "Go to next page" }).click();
      await page.getByText("Booking DT-11 is on hold").waitFor();
      await page.getByRole("button", { name: "Notification type" }).click();
      await page.getByRole("option", { name: "Password change" }).click();
      await page.keyboard.press("Escape");
      await page.getByText("No notifications match your filters.").waitFor();

      failure = true;
      await page.reload();
      await page.getByText("Could not load notifications.").waitFor();
      failure = false;
      await page.getByRole("button", { name: "Try again" }).click();
      await page.getByText("Booking DT-1 is on hold").waitFor();

      if (staff) {
        const actions = page.getByRole("button", {
          name: "Actions for Booking DT-1 is on hold",
        });
        await page.getByRole("button", { name: "Mark all as read" }).click();
        await page
          .getByRole("button", { name: "Notifications", exact: true })
          .waitFor();
        await actions.click();
        await page.getByRole("menuitem", { name: "Mark as unread" }).click();
        await page
          .getByRole("button", { name: "Notifications, 1 unread" })
          .waitFor();
        const clear = page.getByRole("button", { name: "Delete all read" });
        await clear.click();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await page.getByText("Booking DT-2 is on hold").waitFor();
        await clear.click();
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Delete", exact: true })
          .click();
        await page
          .getByText("Booking DT-2 is on hold")
          .waitFor({ state: "detached" });
        failure = true;
        await actions.click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByText("Could not update notifications.").waitFor();
        failure = false;
        await page.reload();
        await page
          .getByRole("button", { name: "Notifications, 1 unread" })
          .waitFor();
      }

      await page.getByRole("button", { name: "Switch to Vietnamese" }).click();
      await page.waitForURL(origin + "/vi/" + area + "/notifications");
      await page
        .getByText("Đã giữ chỗ cho đơn DT-1", { exact: true })
        .waitFor();
      await context.close();
    }
  },
);
