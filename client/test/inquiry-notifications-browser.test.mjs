import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { json } from "node:stream/consumers";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "dashboard opens a consultation inquiry from the notification bell",
  { skip: !playwrightModule },
  async (t) => {
    const inquiry = {
      id: "134fd139-b0cf-4794-a706-c21a7011928f",
      name: "Lan Nguyen",
      email: "lan@example.test",
      status: "new",
      createdAt: "2030-01-01T16:50:00.000Z",
    };
    const notice = {
      id: "5da6ef05-33da-43aa-8316-944fd14adc35",
      type: "INQUIRY_CREATED",
      priority: "NORMAL",
      occurredAt: inquiry.createdAt,
      readAt: null,
      target: { kind: "INQUIRY", id: inquiry.id },
      data: { name: inquiry.name },
    };
    let items = [notice];
    const customer = {
      userId: "client-a",
      fullName: "Customer Example",
      email: "customer@example.test",
      createdAt: inquiry.createdAt,
      updatedAt: inquiry.createdAt,
      role: { name: "client", id: "0123456789abcdef01234567" },
      accessProtected: false,
      status: "active",
    };
    const oldRequest = {
      id: "6c69ad21-bfb4-4f59-b248-1e9c1d732bfd",
      type: "cancellation",
      status: "rejected",
      reason: "customer_requested",
      createdAt: inquiry.createdAt,
      expiresOn: "2030-01-30",
      resolutionReason: "Earlier decision",
    };
    const booking = {
      ...inquiry,
      code: "DT-102",
      departureId: inquiry.id,
      departureCode: "001",
      tourId: inquiry.id,
      tourTitle: "Da Lat",
      departureDate: "2030-01-30",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      adultPriceVnd: 900000,
      totalVnd: 900000,
      guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
      status: "confirmed",
      holdExpiresAt: inquiry.createdAt,
      createdBy: "staff",
      customerRequest: {
        ...oldRequest,
        id: notice.id,
        status: "pending",
        resolutionReason: undefined,
      },
      requestHistory: { items: [oldRequest] },
    };
    const writes = [];
    const bff = createServer(async (request, response) => {
      let data = null;

      if (request.url === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/inquiries",
            "inquiry.get_all",
            "inquiry.update",
            "UI:dashboard/customers",
            "customer.get_all",
            "UI:dashboard/bookings",
            "booking.get_all",
            "booking.cancel",
            "UI:dashboard/transactions",
            "payment.read",
            "payment.reconcile",
            "UI:dashboard/departure-operations",
            "departure_operation.get_all",
            "departure_operation.get_detail",
            "departure_operation.update",
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (request.url === "/notifications" && request.method === "GET") {
        data = {
          items,
          total: items.length,
          unreadCount: items.filter((item) => !item.readAt).length,
        };
      } else if (request.method === "PATCH") {
        writes.push({ path: request.url, body: await json(request) });
        const item = items.find((entry) => request.url.includes(entry.id));
        item.readAt = "2030-01-01T17:00:00.000Z";
        data = { unreadCount: 0 };
      } else if (request.url === "/user/customers/" + customer.userId) {
        data = customer;
      } else if (request.url.startsWith("/user/customers?")) {
        data = { customers: [], total: 0 };
      } else if (
        request.url ===
        "/departure-operations/" + booking.id + "/tasks"
      ) {
        data = {
          items: [
            {
              id: notice.id,
              departureId: booking.id,
              kind: "complaint",
              content: "Review meal quality",
              operatorId: "staff-a",
              operatorName: "Staff A",
              dueDate: "2030-01-13",
              revision: 1,
              status: "pending",
              historyJson: "[]",
            },
          ],
        };
      } else if (request.url.startsWith("/departure-operations/cases/list")) {
        data = {
          completed: false,
          total: 1,
          pending: 1,
          awaitingRefund: 0,
          resolved: 0,
          overdue: 0,
          items: [
            {
              departureId: booking.id,
              bookingId: notice.id,
              departureCode: "KH-031",
              bookingCode: "DT-102",
              name: "Customer Example",
              status: "change_requested",
              reconciliationRequired: false,
              overdue: false,
              escalation: false,
              directContact: false,
              bookingStatus: "confirmed",
              history: [],
            },
          ],
        };
      } else if (
        request.url.startsWith("/departure-operations/" + booking.id + "?")
      ) {
        data = {
          id: booking.id,
          code: "KH-031",
          tourId: booking.id,
          tourTitle: booking.tourTitle,
          departureDate: "2030-01-09",
          capacity: 30,
          confirmedSeats: 3,
          completePassengers: 3,
          missingPassengers: 0,
          operationStatus:
            items[0].target.kind === "CANCELLATION_CASE"
              ? "cancelled"
              : "completed",
          operationRevision: 1,
          meetingRevision: 1,
          canStartGathering: false,
        };
      } else if (request.url.startsWith("/departure-operations")) {
        data = { items: [], total: 0 };
      } else if (request.url === "/payments/transactions/" + notice.id) {
        data = {
          transactionId: notice.id,
          providerTransactionId: "73531",
          amount: 2100000,
          occurredAt: inquiry.createdAt,
          status: "RECONCILIATION_REQUIRED",
          bankCode: "VCB",
          accountNumber: "0012345678",
          content: "Payment without booking code",
        };
      } else if (request.url.startsWith("/payments/transactions")) {
        data = { transactions: [], total: 0 };
      } else if (request.url.startsWith("/bookings/" + booking.id)) {
        data = booking;
      } else if (request.url.startsWith("/bookings")) {
        data = { items: [], total: 0, filterDepartures: [] };
      } else if (request.url === "/inquiries/" + inquiry.id) {
        data = inquiry;
      } else if (request.url.startsWith("/inquiries")) {
        data = { items: [], total: 0 };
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
      { name: "session_access", value: "test.staff-a.token", url: origin },
    ]);
    const page = await context.newPage();
    const url = origin + "/en/dashboard/inquiries";
    await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
    const bell = page.getByRole("button", { name: /Notifications.*1 unread/ });
    await bell.click({ timeout: 60_000 });
    assert.equal(await bell.textContent(), "1");
    assert.deepEqual(writes, []);
    await page.getByRole("button", { name: /New inquiry.*Lan Nguyen/ }).click();
    await page.waitForURL(url + "?record=" + inquiry.id);
    await page.getByRole("dialog").getByText(inquiry.email).waitFor();
    assert.deepEqual(writes, [
      { path: "/notifications/" + notice.id + "/read", body: { read: true } },
    ]);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Notifications", exact: true })
      .waitFor();

    const assignment = {
      ...notice,
      id: "c9702be2-b774-45a5-832b-d05f862e44dd",
      type: "INQUIRY_ASSIGNED",
      readAt: null,
    };
    items = [
      assignment,
      {
        ...notice,
        type: "INQUIRY_FOLLOW_UP",
        data: {
          ...notice.data,
          workStatus: "PROCESSED",
          workChangedAt: notice.readAt,
          workChangedBy: "Staff B",
        },
      },
    ];

    await page.goto(url);
    await bell.click();
    await page.getByText(/Processed.*Staff B/).waitFor();
    await page
      .getByRole("button", { name: /Inquiry assigned.*Lan Nguyen/ })
      .click();
    await page.waitForURL(url + "?record=" + inquiry.id);
    await page.getByRole("dialog").getByText(inquiry.email).waitFor();
    assert.equal(
      writes.at(-1).path,
      "/notifications/" + assignment.id + "/read",
    );

    assignment.data = {
      ...notice.data,
      workStatus: "TRANSFERRED",
      workChangedAt: notice.readAt,
    };
    await page.goto(origin + "/vi/dashboard/inquiries", { timeout: 120000 });
    await page.getByRole("button", { name: "Thông báo", exact: true }).click();
    await page.getByText(/Đã chuyển giao/).waitFor();
    await page.getByText(/Đã xử lý.*Staff B/).waitFor();
    items = [
      {
        ...notice,
        readAt: null,
        type: "CUSTOMER_SUPPORT_ASSIGNED",
        target: { kind: "CUSTOMER", id: customer.userId },
        data: { name: customer.fullName },
      },
    ];
    await page.goto(url);
    await bell.click();
    await page
      .getByRole("button", {
        name: /^Customer support assigned.*Customer Example/,
      })
      .click();
    await page.waitForURL(
      origin + "/en/dashboard/customers?record=" + customer.userId,
    );
    await page.getByRole("dialog").getByText(customer.email).waitFor();
    items = [
      {
        ...notice,
        type: "BOOKING_CANCELLATION_REQUESTED",
        readAt: null,
        target: { kind: "BOOKING_CANCELLATION", id: booking.id },
        data: { bookingCode: booking.code, requestId: oldRequest.id },
      },
    ];
    await page.goto(url);
    await bell.click();
    await page
      .getByRole("button", { name: /Cancellation requested.*DT-102/ })
      .click();
    await page.waitForURL(
      origin +
        "/en/dashboard/bookings?record=" +
        booking.id +
        "&mode=customer-requests&request=" +
        oldRequest.id,
    );
    await page.getByRole("dialog").getByText("Earlier decision").waitFor();
    items = [
      {
        ...notice,
        type: "TRANSACTION_RECONCILIATION_REQUIRED",
        priority: "ATTENTION",
        readAt: null,
        target: { kind: "TRANSACTION", id: notice.id },
        data: { amountVnd: "2100000" },
      },
    ];
    await page.goto(url);
    await bell.click();
    await page
      .getByRole("button", { name: /Reconciliation required.*2,100,000/ })
      .click();
    await page.waitForURL(
      origin + "/en/dashboard/transactions?record=" + notice.id,
    );
    await page
      .getByRole("dialog")
      .getByText("Payment without booking code")
      .waitFor();
    items = [
      {
        ...notice,
        type: "DEPARTURE_TASK_OVERDUE",
        priority: "URGENT",
        readAt: null,
        target: { kind: "DEPARTURE_TASK", id: booking.id },
        data: {
          departureCode: "KH-031",
          taskId: notice.id,
          dueDate: "2030-01-13",
        },
      },
    ];
    await page.goto(url);
    await bell.click();
    await page.getByRole("button", { name: /Task overdue.*KH-031/ }).click();
    await page.waitForURL(
      origin +
        "/en/dashboard/departure-operations?record=" +
        booking.id +
        "&mode=tasks&task=" +
        notice.id,
    );
    await page
      .getByRole("dialog")
      .locator('[aria-current="true"]')
      .getByText("Review meal quality")
      .waitFor();
    items = [
      {
        ...notice,
        type: "CANCELLATION_CHANGE_REQUESTED",
        priority: "ATTENTION",
        readAt: null,
        target: { kind: "CANCELLATION_CASE", id: booking.id },
        data: { bookingCode: "DT-102", bookingId: notice.id },
      },
    ];
    await page.goto(url);
    await bell.click();
    await page
      .getByRole("button", { name: /Replacement departure requested.*DT-102/ })
      .click();
    await page.waitForURL(
      origin +
        "/en/dashboard/departure-operations?record=" +
        booking.id +
        "&mode=cases&booking=" +
        notice.id,
    );
    await page
      .getByRole("dialog")
      .getByText("Handle booking DT-102")
      .first()
      .waitFor();
  },
);
