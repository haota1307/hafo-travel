import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "business sheets show current progress, hide stale warnings and restrict technical links",
  { skip: !playwrightModule },
  async (t) => {
    const bookingId = randomUUID();
    const paymentId = randomUUID();
    const refundId = randomUUID();
    const departureId = randomUUID();
    const runId = randomUUID();
    const createdAt = new Date().toISOString();
    const grants = [
      "UI:dashboard",
      "UI:dashboard/bookings",
      "booking.get_all",
      "UI:dashboard/payments",
      "payment.read",
      "payment.create",
      "UI:dashboard/refunds",
      "refund.read",
      "UI:dashboard/departure-operations",
      "departure_operation.get_all",
      "departure_operation.get_detail",
    ];
    const tour = {
      tourId: randomUUID(),
      tourTitle: "Mountain",
      departureDate: "2099-01-12",
    };
    const responses = {
      ["/bookings/" + bookingId]: {
        id: bookingId,
        ...tour,
        code: "DT-100",
        name: "Customer",
        departureId,
        departureCode: "D-200",
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        adultPriceVnd: 7000000,
        totalVnd: 7000000,
        paidVnd: 5000000,
        refundedVnd: 0,
        retainedVnd: 5000000,
        remainingVnd: 2000000,
        refundableVnd: 0,
        paymentStatus: "partial",
        status: "confirmed",
        guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
        holdExpiresAt: createdAt,
        createdAt,
        createdBy: "staff",
      },
      ["/payments/" + paymentId]: {
        paymentId,
        paymentCode: "PAY-123",
        referenceId: bookingId,
        collectionId: randomUUID(),
        amount: 5000000,
        createdAt,
        expiresAt: createdAt,
        description: "Deposit",
        status: "SUCCEEDED",
      },
      ["/payments/refunds/" + refundId]: {
        refundId,
        bookingId,
        bookingCode: "DT-100",
        code: "RF-123",
        amount: 5000000,
        method: "cash",
        reason: "booking_cancelled",
        createdAt,
        occurredAt: createdAt,
        createdBy: "staff",
      },
      ["/departure-operations/" + departureId]: {
        id: departureId,
        ...tour,
        code: "D-200",
        capacity: 20,
        confirmedSeats: 1,
        completePassengers: 1,
        missingPassengers: 0,
        operationStatus: "cancelled",
        operationRevision: 2,
        canStartGathering: false,
        meetingRevision: 1,
      },
      ["/sagas/" + runId]: {
        id: runId,
        name: "BookingPaymentSettlementSaga",
        status: "reconciling",
        references: ["PAY-123"],
        revision: 1,
        startedAt: createdAt,
        updatedAt: createdAt,
        steps: [],
        signalTraces: [],
        interventions: [],
        children: [],
      },
      "/sagas": {
        items: [],
        total: 0,
        statistics: {
          processing: 0,
          waiting: 0,
          intervention: 0,
          completed: 0,
        },
      },
    };
    const statuses = {
      ["/sagas/status/bookings/" + bookingId]: [
        { operation: "departureChange", status: "syncing" },
        { operation: "transfer", status: "review" },
      ],
      ["/sagas/status/departures/" + departureId]: [
        { operation: "cancellation", status: "syncing" },
        { operation: "cancelBooking", reference: "DT-100", status: "review" },
      ],
      ["/sagas/status/payments/" + paymentId]: [
        { operation: "transfer", status: "review", runId },
      ],
      ["/sagas/status/refunds/" + refundId]: [
        { operation: "refund", status: "syncing", runId },
      ],
    };
    let reader = false;
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://localhost");
      const data =
        pathname === "/site-settings"
          ? null
          : pathname === "/user/me"
            ? {
                permissions: reader
                  ? [...grants, "UI:dashboard/sagas", "saga.read"]
                  : grants,
                user: {
                  userId: "staff",
                  fullName: "Operator",
                  email: "test@example.test",
                  roles: [{ id: "staff", name: "staff" }],
                },
              }
            : statuses[pathname]
              ? { items: statuses[pathname] }
              : (responses[pathname] ?? { items: [], payments: [], total: 0 });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    async function open(route, id, mode = "") {
      const page = await browser.newPage();

      await page
        .context()
        .addCookies([
          { name: "session_access", value: "test.operator.token", url: origin },
        ]);
      await page.goto(
        origin + "/en/dashboard/" + route + "?record=" + id + mode,
        { timeout: 120000, waitUntil: "domcontentloaded" },
      );

      return page;
    }

    const booking = await open("bookings", bookingId, "&mode=payments");
    const sheet = booking.getByRole("dialog");
    await sheet.getByText(/Updating the fare/).waitFor({ timeout: 15000 });
    assert.match((await sheet.innerText()).replace(/\s+/g, " "), /2,000,000/);
    assert.equal(await sheet.locator('a[href*="sagas"]').count(), 0);
    assert.equal(
      await sheet.getByRole("button", { name: "Create transfer QR" }).count(),
      0,
    );
    statuses["/sagas/status/bookings/" + bookingId] = [];
    await sheet
      .getByText(/Updating the fare/)
      .waitFor({ state: "hidden", timeout: 8000 });
    await sheet
      .getByRole("button", { name: "Create transfer QR" })
      .waitFor({ timeout: 5000 });
    await booking.close();

    const departure = await open("departure-operations", departureId);
    await departure
      .getByRole("dialog")
      .getByText(/DT-100/)
      .waitFor({ timeout: 9000 });
    statuses["/sagas/status/departures/" + departureId] = [
      { operation: "cancellation", status: "completed" },
    ];
    await departure
      .getByText(/System processing complete/)
      .waitFor({ timeout: 8000 });
    assert.equal(await departure.getByText(/DT-100/).count(), 0);
    await departure.close();

    reader = true;
    const refund = await open("refunds", refundId);
    await refund
      .getByText(/Syncing the refund receipt/)
      .waitFor({ timeout: 9000 });
    await refund.close();

    const payment = await open("payments", paymentId);
    await payment
      .getByText(/Check the incoming transfer/)
      .waitFor({ timeout: 9000 });
    await payment.getByRole("dialog").locator('a[href*="sagas"]').click();
    await payment.waitForURL("**/dashboard/sagas?record=" + runId);
    await payment
      .getByRole("dialog")
      .getByText("PAY-123", { exact: false })
      .first()
      .waitFor();
  },
);
