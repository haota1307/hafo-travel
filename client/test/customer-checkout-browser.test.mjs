import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { json } from "node:stream/consumers";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "guests review localized age ranges, send one payment choice and reopen the held booking with its QR",
  { skip: !playwrightModule },
  async (t) => {
    const departureId = randomUUID();
    const booking = {
      id: randomUUID(),
      code: "DT-031",
      status: "pending",
      tourTitle: "Mountain tour",
      departureDate: "2099-01-12",
      holdExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      name: "Test Customer",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      adultPriceVnd: 900000,
      totalVnd: 900000,
      remainingVnd: 900000,
      paidVnd: 0,
      refundedVnd: 0,
      refunds: [],
      refundStatus: "not_refunded",
      paymentStatus: "unpaid",
      canEditDetails: true,
      canEditPassengers: true,
      passengers: [],
      itinerary: [],
      payments: [],
      history: [],
    };
    const payment = {
      id: randomUUID(),
      code: "PAY-031",
      status: "PENDING",
      amountVnd: booking.totalVnd,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      transfer: {
        bankCode: "VCB",
        accountNumber: "123456",
        accountName: "TEST",
        content: "PAY031",
      },
    };
    const writes = [];
    const path = "/account/bookings/" + booking.id;
    const now = new Date("2030-01-11T03:20:00.000Z");
    const depositOrder = {
      ...booking,
      id: randomUUID(),
      code: "DT-032",
      holdExpiresAt: "2030-01-11T03:30:00.000Z",
    };
    const depositPath = "/account/bookings/" + depositOrder.id;
    const expired = {
      ...payment,
      id: randomUUID(),
      code: "PAY-032",
      status: "EXPIRED",
      amountVnd: 270000,
      expiresAt: "2030-01-11T03:15:00.000Z",
      transfer: undefined,
    };
    const reissued = {
      ...payment,
      id: randomUUID(),
      code: "PAY-033",
      amountVnd: expired.amountVnd,
      expiresAt: depositOrder.holdExpiresAt,
      transfer: { ...payment.transfer, content: "PAY033" },
    };
    const full = {
      ...reissued,
      id: randomUUID(),
      code: "PAY-034",
      amountVnd: depositOrder.totalVnd,
      transfer: { ...payment.transfer, content: "PAY034" },
    };
    let current = expired;
    let paymentNotice;
    let ready = false;

    const bff = createServer(async (request, response) => {
      const url = new URL(request.url, "http://localhost");
      let data = null;

      if (url.pathname === "/user/me") {
        data = {
          permissions: [],
          user: {
            userId: "customer-a",
            email: "customer@example.com",
            fullName: booking.name,
            phoneNumber: "0901234567",
            roles: [{ id: "customer", name: "client" }],
          },
        };
      } else if (url.pathname === "/public/tours/by-id/12") {
        data = {
          publicPath: "/retreats/mountain-tour-12",
          publicPaths: {},
          slug: "mountain-tour",
          guestAgeRules: { childMinAge: 3, adultMinAge: 10 },
          page: {
            title: booking.tourTitle,
            description: "",
            locationLabel: "",
            dates: "",
            guests: "",
          },
          departures: [
            {
              id: departureId,
              code: "D-1",
              departureDate: booking.departureDate,
              remainingSeats: 5,
              priceVnd: booking.totalVnd,
              childPriceVnd: 450000,
              infantPriceVnd: 0,
            },
          ],
        };
      } else if (url.pathname === depositPath) {
        data = depositOrder;
      } else if (url.pathname.startsWith(depositPath + "/payments/")) {
        if (request.method === "POST") {
          writes.push({ path: url.pathname, body: await json(request) });
          current = current === expired ? reissued : full;
        }

        data = {
          booking: depositOrder,
          payment: current,
          canReissue: current === expired,
          canSwitchToFull: current !== full,
        };
      } else if (
        request.method === "POST" &&
        url.pathname === path + "/payments"
      ) {
        writes.push({ path: url.pathname, body: await json(request) });
        ready = true;
        data = { booking, paymentCreating: true };
      } else if (
        request.method === "POST" &&
        url.pathname.startsWith("/account/bookings")
      ) {
        writes.push({ path: url.pathname, body: await json(request) });
        data = { outcome: "created", booking };
      } else if (url.pathname === "/account/bookings") {
        data = { items: [] };
      } else if (url.pathname === path) {
        data = booking;
      } else if (url.pathname === path + "/payments/current" && paymentNotice) {
        data = { booking, paymentNotice, canCreate: false };
      } else if (url.pathname.startsWith(path + "/payments/")) {
        data = ready
          ? { booking, payment }
          : { booking, paymentCreating: true };
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    const visitor = await browser.newPage();
    await visitor.goto(origin + "/vi/retreats/mountain-tour-12", {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await visitor.getByRole("button", { name: "Từ chối", exact: true }).click();
    const children = visitor.getByRole("button", {
      name: "Xem mốc tuổi của nhóm Trẻ em",
    });

    await children.hover();
    await visitor
      .getByText("Từ 3 đến dưới 10 tuổi, tính vào ngày khởi hành", {
        exact: true,
      })
      .waitFor();
    const selection = await visitor.locator("body").innerText();

    assert.doesNotMatch(selection, /Tuổi tính vào ngày khởi hành\./);
    assert.match(selection, /Trẻ em\s+450\.000\s+VND/);
    assert.match(selection, /Em bé\s+Miễn phí/);
    await visitor.close();

    const context = await browser.newContext();
    await context.addCookies([
      { name: "session_access", value: "test.customer-a.token", url: origin },
    ]);
    const page = await context.newPage();
    const query = new URLSearchParams({
      departureId,
      adultCount: "1",
      childCount: "0",
      infantCount: "0",
    });

    await page.goto(origin + "/en/retreats/mountain-tour-12/book?" + query, {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: "Decline", exact: true }).click();
    await page.locator('input[name="phoneNumber"]').fill("0901234567");
    const summary = await page.locator("dl").innerText();

    assert.match(summary, /Adults\s+Ages 10 and up/);
    assert.match(summary, /Children\s+Ages 3 to under 10/);
    assert.match(summary, /Infants\s+Under 3/);
    assert.match(
      await page.locator("body").innerText(),
      /Age is calculated on the departure date/,
    );
    await page.locator('input[value="full"]').check();
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await page.getByText("Booking DT-031", { exact: true }).waitFor();
    await page.getByText("Preparing your payment QR…").waitFor();
    await page
      .getByRole("button", { name: "Try again" })
      .waitFor({ timeout: 3000 });
    paymentNotice = "contactSupport";
    await page
      .getByText(/We could not verify your payment request/)
      .waitFor({ timeout: 6500 });
    assert.equal(
      await page.getByRole("button", { name: "Try again" }).count(),
      0,
    );
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /saga|compensation|reconciling/i,
    );
    paymentNotice = undefined;
    await page.close();
    assert.deepEqual(
      writes.map(({ path, body }) => [path, body.paymentChoice]),
      [["/account/bookings", "full"]],
    );

    const reopened = await context.newPage();
    await reopened.route("**/qr?*", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"/>',
      }),
    );
    await reopened.goto(origin + "/en" + path, {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await reopened.getByText("Preparing your payment QR…").waitFor();
    await reopened.getByRole("button", { name: "Try again" }).click();
    await reopened
      .getByText(payment.transfer.content, { exact: true })
      .waitFor();
    const qr = reopened.getByRole("img", { name: "Bank transfer QR code" });
    await qr.waitFor();
    assert.ok((await qr.getAttribute("src")).includes(payment.id));
    assert.match(
      (await reopened.getByRole("timer").allTextContents()).join(" "),
      /Seat hold .*QR expires in/,
    );
    assert.deepEqual(writes.slice(1), [
      { path: path + "/payments", body: { choice: "retry" } },
    ]);

    paymentNotice = "updatingFare";
    await reopened.reload();
    await reopened.getByText(/Updating your fare/).waitFor({ timeout: 6000 });
    assert.equal(await qr.count(), 0);
    paymentNotice = undefined;
    await qr.waitFor({ timeout: 8000 });

    await reopened.clock.setFixedTime(now);
    await reopened.goto(origin + "/en" + depositPath, {
      waitUntil: "domcontentloaded",
    });
    await reopened.getByRole("button", { name: "Get a new QR code" }).click();
    await reopened.getByText("PAY033", { exact: true }).waitFor();
    assert.ok((await qr.getAttribute("src")).includes(reissued.id));
    assert.deepEqual(await reopened.getByRole("timer").allTextContents(), [
      "Seat hold 10:00",
      "QR expires in 10:00",
    ]);

    await reopened
      .getByRole("button", { name: "Switch to full payment" })
      .click();
    const confirm = reopened.getByRole("button", {
      name: "Confirm full payment",
    });
    await confirm.waitFor();
    assert.equal(writes.length, 3);
    await confirm.click();
    await reopened
      .getByText("Discard the previous deposit QR code.", { exact: false })
      .waitFor();
    await reopened.getByText("PAY034", { exact: true }).waitFor();
    assert.ok((await qr.getAttribute("src")).includes(full.id));
    assert.deepEqual(writes.slice(2), [
      { path: depositPath + "/payments/" + expired.id + "/reissue", body: {} },
      {
        path: depositPath + "/payments/" + reissued.id + "/switch-to-full",
        body: { confirmed: true },
      },
    ]);
  },
);
