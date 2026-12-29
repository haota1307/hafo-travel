import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { json } from "node:stream/consumers";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "a customer opens a booking and a post-trip review from the translated bell",
  { skip: !playwrightModule },
  async (t) => {
    const notice = {
      id: "5da6ef05-33da-43aa-8316-944fd14adc35",
      type: "BOOKING_HELD",
      priority: "NORMAL",
      occurredAt: "2030-01-01T16:50:00.000Z",
      readAt: null,
      target: {
        kind: "CUSTOMER_BOOKING",
        id: "134fd139-b0cf-4794-a706-c21a7011928f",
      },
      data: {
        bookingCode: "DT-031",
        holdExpiresAt: "2030-01-01T17:20:00.000Z",
      },
    };
    const booking = {
      id: notice.target.id,
      code: "DT-031",
      holdExpiresAt: notice.data.holdExpiresAt,
      tourTitle: "Da Lat",
      departureDate: "2030-02-11",
      status: "pending",
      name: "An Nguyen",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      adultPriceVnd: 900000,
      totalVnd: 900000,
      remainingVnd: 900000,
      paidVnd: 0,
      refundedVnd: 0,
      refunds: [
        {
          code: "RF-91",
          amountVnd: 1000000,
          method: "cash",
          occurredAt: notice.occurredAt,
        },
      ],
      refundStatus: "not_refunded",
      paymentStatus: "unpaid",
      canEditDetails: true,
      canEditPassengers: true,
      passengers: [],
      itinerary: [],
      payments: [],
      history: [],
    };
    const writes = [];

    const bff = createServer(async (request, response) => {
      let data = null;

      if (request.url === "/user/me") {
        data = {
          permissions: [],
          user: {
            userId: "customer-a",
            email: "customer@example.com",
            fullName: "An Nguyen",
            roles: [{ id: "customer", name: "client" }],
          },
        };
      } else if (request.url === "/notifications" && request.method === "GET") {
        data = {
          items: [notice],
          total: 1,
          unreadCount: notice.readAt ? 0 : 1,
        };
      } else if (request.url.startsWith("/account/bookings?")) {
        data = { items: [] };
      } else if (request.url === `/account/bookings/${booking.id}?locale=en`) {
        data = booking;
      } else if (
        request.url ===
        `/account/bookings/${booking.id}/payments/current?locale=en`
      ) {
        data = { booking };
      } else if (request.method === "PATCH") {
        writes.push({ path: request.url, body: await json(request) });
        notice.readAt = "2030-01-01T16:55:00.000Z";
        data = { unreadCount: 0 };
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
      { name: "session_access", value: "test.customer-a.token", url: origin },
    ]);
    const page = await context.newPage();

    await page.goto(origin + "/vi/account", {
      timeout: 120_000,
      waitUntil: "domcontentloaded",
    });

    const bell = page.getByRole("button", { name: /Thông báo.*1/ });
    await bell.click();
    const panel = page.getByRole("dialog", { name: "Thông báo" });

    await panel.getByText("Đã giữ chỗ cho đơn DT-031").waitFor();
    await panel.getByText("Hạn thanh toán: 00:20 02/01/2030").waitFor();
    const sentAt = panel.getByText("23:50", { exact: true });
    await sentAt.hover();
    assert.equal(await sentAt.getAttribute("title"), null);
    const tooltip = page
      .locator('[data-slot="tooltip-content"]')
      .filter({ hasText: "23:50 01/01/2030" });
    await tooltip.waitFor();
    await panel.getByText("Đã giữ chỗ cho đơn DT-031").hover();
    await tooltip.waitFor({ state: "hidden" });

    assert.equal(await bell.textContent(), "1");
    assert.deepEqual(writes, []);

    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole("button", { name: "Chuyển sang Tiếng Anh" }).click();
    await page.getByRole("button", { name: /Notifications.*1 unread/ }).click();
    const english = page.getByRole("dialog", { name: "Notifications" });

    await english.getByText("Payment deadline: 00:20 02/01/2030").waitFor();
    const box = await english.boundingBox();

    assert.ok(box.x >= 0 && box.x + box.width <= 360);

    await english
      .getByRole("button", { name: /^Booking DT-031 is on hold/ })
      .click();
    await page.waitForURL(origin + "/en/account/bookings/" + notice.target.id);
    await page.getByRole("heading", { name: /DT-031.*Da Lat/ }).waitFor();

    assert.deepEqual(writes, [
      { path: "/notifications/" + notice.id + "/read", body: { read: true } },
    ]);

    await page.reload();
    const readBell = page.getByRole("button", {
      name: "Notifications",
      exact: true,
    });

    await readBell.click();
    await english.getByText("Booking DT-031 is on hold").waitFor();

    assert.equal(await readBell.textContent(), "");
    assert.equal(
      await english.getByRole("listitem").getByText("Unread").count(),
      0,
    );
    await page.keyboard.press("Escape");
    notice.readAt = null;
    notice.type = "BOOKING_PAID_CONFIRMED";
    notice.target.kind = "CUSTOMER_PAYMENT";
    notice.data = { bookingCode: "DT-031", amountVnd: "10000000" };
    await readBell.click();
    await english
      .getByText("Received VND 10,000,000 for booking DT-031.")
      .waitFor();
    await english
      .getByRole("button", { name: /^Paid in full and booking confirmed/ })
      .click();
    await page.waitForURL(
      origin + "/en/account/bookings/" + notice.target.id + "#payment",
    );
    await page.locator("#payment").waitFor();
    notice.readAt = null;
    notice.type = "PAYMENT_HOLD_REMINDER";
    notice.priority = "ATTENTION";
    notice.data = {
      bookingCode: "DT-031",
      deadline: "2030-01-01T17:20:00.000Z",
    };
    await readBell.click();
    await english
      .getByText("Please pay for booking DT-031 by 00:20 02/01/2030.")
      .waitFor();
    await page.keyboard.press("Escape");
    notice.type = "REFUND_RECORDED";
    notice.target.kind = "CUSTOMER_BOOKING";
    notice.priority = "NORMAL";
    notice.data = {
      bookingCode: "DT-031",
      refundId: "4f5e7a64-e93e-49e0-a757-f0de155e6691",
      refundCode: "RF-91",
      amountVnd: "1000000",
    };
    await page.reload();
    await page.getByRole("button", { name: /Notifications.*1 unread/ }).click();
    await english
      .getByRole("button", { name: /Refund recorded.*RF-91/ })
      .click();
    await page.waitForURL(
      origin + "/en/account/bookings/" + booking.id + "#refund-RF-91",
    );
    await page.locator("#refund-RF-91").waitFor();
    notice.type = "DEPARTURE_REMINDER";
    notice.target.kind = "CUSTOMER_MEETING";
    notice.readAt = null;
    notice.data = {
      bookingCode: "DT-031",
      meetingDate: "2030-02-11",
      meetingTime: "07:30",
      locationName: "City Hall",
    };
    await page.reload();
    await page.getByRole("button", { name: /Notifications.*1 unread/ }).click();
    await english
      .getByRole("button", { name: /Departure reminder.*07:30.*City Hall/ })
      .click();
    await page.waitForURL(
      origin + "/en/account/bookings/" + booking.id + "#itinerary",
    );
    await page.locator("#itinerary").waitFor();
    booking.departureId = "fad41fd1-09bc-4cbc-9806-b84cc3a480e1";
    booking.departureCancellation = "Storm forecast";
    booking.status = "confirmed";
    booking.remainingVnd = 0;
    booking.canRequestCancellation = true;
    booking.canRequestDepartureChange = true;
    notice.type = "DEPARTURE_CANCELLED";
    notice.priority = "URGENT";
    notice.target.kind = "CUSTOMER_DEPARTURE_CANCELLATION";
    notice.readAt = null;
    notice.data = {
      bookingCode: "DT-031",
      departureCode: "KH-031",
      departureId: booking.departureId,
      outcome: "awaiting_choice",
    };
    await page.reload();
    await page.getByRole("button", { name: /Notifications.*1 unread/ }).click();
    await english
      .getByRole("button", { name: /Departure cancelled.*DT-031/ })
      .click();
    await page.waitForURL(
      origin +
        "/en/account/bookings/" +
        booking.id +
        "#cancelled-" +
        booking.departureId,
    );
    await page
      .locator("#cancelled-" + booking.departureId)
      .getByText("Storm forecast")
      .waitFor();

    delete booking.departureCancellation;
    booking.canReview = false;
    booking.tripPhase = "completed";
    notice.type = "TOUR_REVIEW_INVITATION";
    notice.priority = "NORMAL";
    notice.target.kind = "CUSTOMER_BOOKING";
    notice.readAt = null;
    notice.data = { bookingCode: booking.code };

    await page.reload();
    await page.getByRole("heading", { name: /DT-031.*Da Lat/ }).waitFor();
    booking.canReview = true;
    await page.getByRole("button", { name: /Notifications.*1 unread/ }).click();
    await english
      .getByRole("button", { name: /Review your trip.*DT-031/ })
      .click();
    await page.waitForURL(
      origin + "/en/account/bookings/" + booking.id + "#review",
    );
    await page
      .locator("#review")
      .getByRole("button", { name: "Submit review" })
      .waitFor();
  },
);
