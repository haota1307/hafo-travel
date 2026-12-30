import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "booking owners see the saved meeting name and directions in their language with independent fallbacks",
  { skip: !playwrightModule },
  async (t) => {
    const meeting = {
      date: "2030-02-11",
      time: "07:30",
      locationName: "Tòa thị chính",
      locationNameEn: "City Hall",
      directionsVi: "Đi qua cổng phía Tây",
      address: "1 Nguyễn Huệ",
      mapsUrl: "https://maps.app.goo.gl/city-hall",
      contactPhone: "0901234567",
      notes: "Bring ID",
    };
    const booking = {
      id: randomUUID(),
      code: "DT-031",
      tourTitle: "Da Lat",
      departureDate: meeting.date,
      status: "confirmed",
      name: "An Nguyen",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      adultPriceVnd: 900000,
      totalVnd: 900000,
      remainingVnd: 0,
      paidVnd: 900000,
      refundedVnd: 0,
      refunds: [],
      refundStatus: "not_refunded",
      paymentStatus: "paid",
      canEditDetails: false,
      canEditPassengers: false,
      passengers: [],
      meeting,
      itinerary: [],
      payments: [],
      history: [],
    };
    const path = "/account/bookings/" + booking.id;
    const notificationId = randomUUID();
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://localhost");
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions: [],
          user: {
            userId: "customer-a",
            email: "customer@example.com",
            fullName: booking.name,
            roles: [{ id: "customer", name: "client" }],
          },
        };
      } else if (pathname === path) {
        data = booking;
      } else if (pathname === "/notifications") {
        data = {
          items: [
            {
              id: notificationId,
              type: "DEPARTURE_MEETING_CHANGED",
              priority: "NORMAL",
              occurredAt: "2030-01-01T16:50:00.000Z",
              readAt: null,
              target: { kind: "CUSTOMER_MEETING", id: booking.id },
              data: {
                bookingCode: booking.code,
                meetingDate: meeting.date,
                meetingTime: meeting.time,
                locationName: meeting.locationName,
                locationNameEn: meeting.locationNameEn,
              },
            },
          ],
          total: 1,
          unreadCount: 1,
        };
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
    const open = async (locale) => {
      await page.goto(origin + "/" + locale + path, {
        timeout: 120000,
        waitUntil: "domcontentloaded",
      });
      await page.locator("#itinerary").waitFor({ timeout: 60000 });
    };
    const checkNotice = async (name, location) => {
      await page.getByRole("button", { name }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByText(/07:30/).waitFor();
      assert.ok((await dialog.textContent()).includes(location));
      await page.keyboard.press("Escape");
    };

    await context.request.get(origin + "/api/backend" + path + "?locale=en", {
      timeout: 120000,
    });
    await open("en");

    for (const value of [
      "City Hall",
      "Đi qua cổng phía Tây",
      "1 Nguyễn Huệ",
      "0901234567",
      "Bring ID",
    ]) {
      assert.equal(
        await page.getByText(value, { exact: true }).count(),
        1,
        value,
      );
    }

    assert.equal(await page.getByText("Tòa thị chính").count(), 0);
    assert.equal(
      await page
        .getByRole("link", { name: "Open Google Maps" })
        .getAttribute("href"),
      meeting.mapsUrl,
    );
    await checkNotice(/Notifications.*1 unread/, "City Hall");

    meeting.directionsEn = "Use west gate";
    await open("vi");
    assert.equal(await page.getByText("Tòa thị chính").count(), 1);
    assert.equal(await page.getByText("Đi qua cổng phía Tây").count(), 1);
    assert.equal(await page.getByText("Use west gate").count(), 0);
    await checkNotice(/Thông báo.*1/, "Tòa thị chính");

    delete meeting.locationNameEn;
    await open("en");
    assert.equal(await page.getByText("Tòa thị chính").count(), 1);
    assert.equal(await page.getByText("Use west gate").count(), 1);
    assert.equal(await page.getByText("Đi qua cổng phía Tây").count(), 0);
    await checkNotice(/Notifications.*1 unread/, "Tòa thị chính");
  },
);
