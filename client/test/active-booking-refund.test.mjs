import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff see a changed refund limit and can retry the same refund after response loss",
  {
    skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome",
    timeout: 300_000,
  },
  async (t) => {
    const booking = {
      id: "c69ec2aa-b6a2-47ec-af9b-78af7bcd1f57",
      code: "DT-014",
      name: "Test customer",
      departureId: "test-departure",
      departureCode: "KH-014",
      tourId: "test-tour",
      tourTitle: "Test tour",
      departureDate: "2030-01-12",
      status: "confirmed",
      paymentStatus: "overpaid",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      adultPriceVnd: 10_000_000,
      guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
      totalVnd: 8_000_000,
      paidVnd: 10_000_000,
      refundedVnd: 0,
      retainedVnd: 10_000_000,
      remainingVnd: 0,
      refundableVnd: 2_000_000,
      refundStatus: "not_refunded",
      holdExpiresAt: "2030-01-11T00:00:00.000Z",
      createdAt: "2026-12-12T00:00:00.000Z",
      createdBy: "operator",
    };
    const permissions = [
      "UI:dashboard",
      "UI:dashboard/bookings",
      "booking.get_all",
      "UI:dashboard/payments",
      "payment.read",
      "UI:dashboard/refunds",
      "refund.read",
      "refund.create",
    ];
    const submissions = [];
    let currentLimit = booking.refundableVnd;
    let recorded;
    let lostResponses = 0;
    const bff = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let statusCode = 200;
      let message = "OK";
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions,
          user: {
            userId: "operator",
            email: "operator@example.test",
            fullName: "Test operator",
            roles: [{ id: "68a3f2f1b3e811435a8ad006", name: "operator" }],
          },
        };
      } else if (pathname === "/bookings") {
        data = { items: [booking], total: 1 };
      } else if (pathname === `/bookings/${booking.id}`) {
        data = booking;
      } else if (pathname === `/bookings/${booking.id}/adjust-price`) {
        currentLimit = 1_000_000;
        data = { ...booking, totalVnd: 9_000_000, refundableVnd: currentLimit };
      } else if (pathname === `/payments/bookings/${booking.id}/requests`) {
        data = { payments: [], total: 0 };
      } else if (pathname === "/payments/refunds") {
        if (request.method === "POST") {
          let body = "";

          for await (const chunk of request) {
            body += chunk;
          }

          const input = JSON.parse(body);
          const key = request.headers["idempotency-key"];
          submissions.push({ input, key });

          if (!recorded && input.amount > currentLimit) {
            statusCode = 409;
            message = `REFUND_LIMIT_EXCEEDED:${currentLimit}`;
          } else {
            if (!recorded) {
              recorded = {
                ...input,
                refundId: "e8885a7e-ea62-4552-bd30-71034182b236",
                bookingCode: booking.code,
                code: "RF-001",
                createdBy: "operator",
                createdAt: input.occurredAt,
              };
              booking.totalVnd = 9_000_000;
              booking.refundedVnd = 1_000_000;
              booking.retainedVnd = 9_000_000;
              booking.refundableVnd = 0;
              booking.refundStatus = "partially_refunded";
              currentLimit = 0;
            }

            if (lostResponses < 2) {
              lostResponses += 1;
              statusCode = 503;
            } else if (key === submissions[1].key) {
              statusCode = 201;
              data = recorded;
            } else {
              statusCode = 409;
              message = `REFUND_LIMIT_EXCEEDED:${currentLimit}`;
            }
          }
        } else {
          data = { refunds: [] };
        }
      } else if (pathname !== "/site-settings") {
        statusCode = 404;
      }

      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message, data }));
    });
    const api = await listen(bff, t);
    const origin = await startNext(t, api);
    const { chromium } = require(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const context = await browser.newContext();
    await context.addCookies([
      { name: "session_access", value: "test.access.token", url: origin },
    ]);
    const page = await context.newPage();

    await page.goto(`${origin}/en/dashboard/bookings?record=${booking.id}`, {
      timeout: 180_000,
      waitUntil: "domcontentloaded",
    });
    assert.equal(
      (
        await page.request.get(`${origin}/api/backend/bookings/${booking.id}`)
      ).status(),
      200,
    );
    await page
      .getByRole("tab", { name: "Payment", exact: true })
      .click({ timeout: 30_000 });
    await page
      .getByRole("button", { name: "Record refund" })
      .click({ timeout: 10_000 });
    await page.getByLabel("Refund amount").fill("2000000");

    const adjusted = await fetch(`${api}/bookings/${booking.id}/adjust-price`, {
      method: "POST",
    });
    assert.equal(adjusted.status, 200);

    const conflict = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/backend/payments/refunds") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save refund receipt" }).click();
    const conflictResponse = await conflict;
    assert.equal(conflictResponse.status(), 409, await conflictResponse.text());
    await page
      .getByText(/The current refund limit is VND\s+1,000,000/)
      .waitFor();
    assert.equal(submissions[0].input.amount, 2_000_000);
    assert.equal(
      await page.getByLabel("Refund amount").inputValue(),
      "2000000",
    );
    assert.equal(
      await page.getByLabel("Refund amount").getAttribute("max"),
      "1000000",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Save refund receipt" })
        .isEnabled(),
      false,
    );

    await page.getByLabel("Refund amount").fill("1000000");
    await page.getByRole("button", { name: "Save refund receipt" }).click();
    const retry = page.getByRole("button", {
      name: "Retry recording the refund",
    });
    await retry.waitFor();
    await page.waitForFunction(
      () => document.querySelector("#refund-amount")?.max === "0",
    );
    await retry.click();
    await page
      .getByRole("dialog", { name: "Record refund" })
      .waitFor({ state: "hidden" });

    assert.equal(submissions.length, 4);
    assert.ok(submissions[1].key);
    assert.notEqual(submissions[0].key, submissions[1].key);
    assert.deepEqual(submissions.slice(1), Array(3).fill(submissions[1]));
  },
);
