import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { formatDateTime } from "../lib/format-date-time.ts";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const bff = process.env.REFUND_BROWSER_BFF;
const bookingId = process.env.REFUND_BROWSER_BOOKING_ID;
const refundGrants = ["UI:dashboard/refunds", "refund.read"];
const bookingGrants = ["UI:dashboard/bookings", "booking.get_all"];
const createGrants = [
  ...refundGrants,
  ...bookingGrants,
  "UI:dashboard/payments",
  "payment.read",
  "refund.create",
];
const grants = {
  operator: [
    ...createGrants,
    "refund.void",
    "UI:dashboard/users",
    "user.get_all",
    "user.get_by_id",
  ],
  reader: refundGrants,
  denied: [...bookingGrants, "UI:dashboard/refunds"],
  ...Object.fromEntries(
    ["refund.create", "booking.get_all", "payment.read"].map((grant) => [
      grant,
      createGrants.filter((other) => other !== grant),
    ]),
  ),
};

test(
  "staff can record and void a refund from management and reconcile the booking history",
  { skip: !(playwrightModule && bff && bookingId) },
  async (t) => {
    const sessionServer = createServer(async (request, response) => {
      const roleKey = request.headers.authorization?.split(".")[1];
      const role = roleKey ? Buffer.from(roleKey, "base64url").toString() : "";
      const permissions = grants[role] ?? [];
      const userId = `refund-${role}`;

      if (request.url === "/user/me" || request.url === "/site-settings") {
        const data =
          request.url === "/site-settings"
            ? null
            : {
                permissions: ["UI:dashboard", ...permissions],
                user: {
                  userId,
                  email: `${userId}@example.test`,
                  fullName: "Refund fixture staff",
                  roles: [{ id: role, name: role }],
                },
              };

        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));

        return;
      }

      const body = [];

      for await (const chunk of request) {
        body.push(chunk);
      }

      const headers = new Headers({
        "x-test-only": permissions.join(",") || "none",
        "x-test-actor": userId,
      });

      for (const header of ["content-type", "idempotency-key"]) {
        if (request.headers[header]) {
          headers.set(header, request.headers[header]);
        }
      }

      const result = await fetch(`${bff}${request.url}`, {
        method: request.method,
        headers,
        body: body.length ? Buffer.concat(body) : undefined,
      });

      response.writeHead(result.status, { "Content-Type": "application/json" });
      response.end(await result.text());
    });
    const origin = await startNext(t, await listen(sessionServer, t));
    const { chromium } = require(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    async function open(role, path, locale = "en") {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const roleKey = Buffer.from(role).toString("base64url");
      await context.addCookies([
        { name: "session_access", value: `test.${roleKey}.token`, url: origin },
      ]);

      const page = await context.newPage();

      const navigation = await page.goto(
        `${origin}/${locale}/dashboard/${path}`,
        {
          timeout: 120_000,
          waitUntil: "domcontentloaded",
        },
      );
      assert.equal(
        navigation?.status(),
        200,
        `Dashboard navigation failed for ${path}`,
      );

      return page;
    }

    const readerHeaders = { "x-test-only": refundGrants.join(",") };
    const baseline = await fetch(`${bff}/payments/refunds/list`, {
      headers: readerHeaders,
    });
    assert.equal(baseline.status, 200);

    if ((await baseline.json()).total === 0) {
      const empty = await open("reader", "refunds");
      await empty.getByText("There are no refund receipts yet.").waitFor();
      assert.equal(
        await empty.getByRole("button", { name: "Go to next page" }).count(),
        0,
      );
      await empty.close();
    }

    const operatorHeaders = { "x-test-only": grants.operator.join(",") };
    const bookingPath = `${bff}/bookings/${bookingId}?locale=en`;
    const bookingResponse = await fetch(bookingPath, {
      headers: operatorHeaders,
    });
    assert.equal(bookingResponse.status, 200);
    const booking = await bookingResponse.json();
    assert.equal(booking.status, "cancelled");

    const operator = await open("operator", "refunds");
    await operator.locator('[aria-busy="false"] table').waitFor();
    await operator
      .getByRole("button", { name: "Record refund", exact: true })
      .click();
    const form = operator.getByRole("dialog", { name: "Record refund" });
    await form.getByText("Select booking", { exact: true }).click();
    await operator
      .getByPlaceholder("Search by booking code, name, phone or email")
      .fill(booking.code);
    await operator
      .getByRole("option", {
        name: `${booking.code} · ${booking.name}`,
        exact: true,
      })
      .click();

    for (const label of ["Amount retained", "Available to refund"]) {
      const field = form.getByText(label, { exact: true }).locator("..");
      assert.match(
        (await field.innerText()).replace(/\s+/g, " "),
        /VND 3,000,000/,
      );
    }

    await form.getByRole("button", { name: "Continue", exact: true }).click();
    await form.locator("#refund-amount").fill("2000000");

    const createdResponse = operator.waitForResponse(
      (response) =>
        response.url().endsWith("/api/backend/payments/refunds") &&
        response.request().method() === "POST",
    );
    await form.getByRole("button", { name: "Save refund receipt" }).click();
    const createdResult = await createdResponse;
    assert.equal(createdResult.status(), 201, await createdResult.text());

    const created = await createdResult.json();
    const detailResult = await fetch(
      `${bff}/payments/refunds/${created.refundId}?locale=en`,
      {
        headers: readerHeaders,
      },
    );
    assert.equal(detailResult.status, 200);
    const detail = await detailResult.json();
    const operatorSheet = operator.getByRole("dialog", { name: created.code });
    const creator = operatorSheet.getByRole("link", {
      name: "Refund fixture staff",
      exact: true,
    });
    assert.equal(
      await creator.getAttribute("href"),
      "/en/dashboard/users?record=refund-operator",
    );
    await operatorSheet.getByRole("link", { name: /view booking/i }).click();
    await operator
      .getByRole("dialog", { name: "Booking " + booking.code })
      .getByRole("button", { name: "Close", exact: true })
      .first()
      .click();
    await operator
      .getByRole("button", { name: "Actions for booking " + booking.code })
      .click();
    await operator
      .getByRole("menuitem", { name: "Payment", exact: true })
      .click();
    await operator
      .getByRole("button", { name: new RegExp("^" + created.code + "\\b") })
      .click();
    await operator
      .getByRole("dialog", { name: created.code })
      .getByText("Active", { exact: true })
      .waitFor();

    const voidReason = "Duplicate bank entry on the cash ledger";
    const historyPath = `${bff}/payments/refunds?bookingId=${bookingId}`;

    async function checkBooking(refundedVnd, refundableVnd) {
      const deadline = Date.now() + 15_000;
      let current;

      do {
        const result = await fetch(bookingPath, { headers: operatorHeaders });
        assert.equal(result.status, 200);
        current = await result.json();

        if (current.refundedVnd === refundedVnd) {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
      } while (Date.now() < deadline);

      assert.equal(current.refundedVnd, refundedVnd);
      assert.equal(current.refundableVnd, refundableVnd);
      assert.equal(current.retainedVnd, refundableVnd);
    }

    async function checkReceipt(expectedVoidReason) {
      for (const path of [
        `${bff}/payments/refunds/${created.refundId}`,
        historyPath,
      ]) {
        const result = await fetch(path, { headers: operatorHeaders });
        assert.equal(result.status, 200);
        const body = await result.json();
        const receipt = body.refunds
          ? body.refunds.find(({ refundId }) => refundId === created.refundId)
          : body;
        assert.equal(receipt.code, created.code);
        assert.equal(Boolean(receipt.voidedAt), Boolean(expectedVoidReason));
        assert.equal(receipt.voidReason || undefined, expectedVoidReason);
      }
    }

    await checkReceipt();
    await checkBooking(2_000_000, 1_000_000);

    const viewer = await open("reader", "refunds");
    const code = viewer.getByRole("button", {
      name: created.code + " " + detail.bookingCode,
      exact: true,
    });
    await code.waitFor();
    const row = viewer.getByRole("row").filter({ has: code });
    const amount = new Intl.NumberFormat("en", {
      style: "currency",
      currency: "VND",
      currencyDisplay: "code",
    })
      .format(2_000_000)
      .replace(/\s+/g, " ");

    for (const value of [
      detail.bookingCode,
      detail.customerName,
      amount,
      formatDateTime(detail.occurredAt),
      "Cash",
      "Active",
    ]) {
      assert.ok(
        (await row.innerText()).replace(/\s+/g, " ").includes(value),
        value,
      );
    }

    assert.doesNotMatch(await row.innerText(), /—/);
    assert.equal((await row.innerText()).includes(detail.createdBy), false);
    assert.equal((await row.innerText()).includes(detail.tourTitle), false);
    assert.equal(
      (await row.innerText()).includes("Booking cancellation"),
      false,
    );
    await code.click();
    const sheet = viewer.getByRole("dialog", { name: created.code });
    await sheet.waitFor();
    assert.equal((await sheet.innerText()).includes(detail.createdBy), false);
    assert.equal(await sheet.locator('a[href*="/dashboard/users"]').count(), 0);

    for (const value of [
      detail.bookingCode,
      "—",
      amount,
      formatDateTime(detail.occurredAt),
      formatDateTime(detail.createdAt),
    ]) {
      assert.ok(
        (await sheet.innerText()).replace(/\s+/g, " ").includes(value),
        value,
      );
    }

    assert.equal(
      await sheet
        .getByRole("button", { name: /void|edit|record refund/i })
        .count(),
      0,
    );
    assert.equal(
      await sheet.getByRole("link", { name: /view booking/i }).count(),
      0,
    );
    assert.equal(
      await viewer
        .getByRole("button", { name: "Record refund", exact: true })
        .count(),
      0,
    );

    await viewer.reload({ waitUntil: "domcontentloaded" });
    await sheet.waitFor();
    await viewer.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });

    await operator.goto(
      `${origin}/en/dashboard/refunds?record=${created.refundId}`,
    );
    await operatorSheet.waitFor();
    await operator.keyboard.press("Escape");
    await operatorSheet.waitFor({ state: "hidden" });
    await operator
      .getByRole("button", { name: "Actions for " + created.code, exact: true })
      .click();
    await operator
      .getByRole("menuitem", { name: "Void refund record" })
      .click();
    const confirmation = operator.getByRole("dialog", {
      name: "Void refund record",
    });
    const confirm = confirmation.getByRole("button", {
      name: "Void refund record",
    });
    assert.equal(await confirm.isDisabled(), true);
    await confirmation.getByRole("textbox").fill(voidReason);
    await confirm.click();
    await confirmation.waitFor({ state: "hidden" });
    await operator
      .getByRole("button", {
        name: created.code + " " + detail.bookingCode,
        exact: true,
      })
      .click();
    await operatorSheet.getByText(voidReason, { exact: true }).waitFor();
    await operatorSheet.getByText("Voided", { exact: true }).waitFor();
    assert.equal(
      await operatorSheet
        .getByRole("button", { name: "Void refund record" })
        .count(),
      0,
    );
    await checkReceipt(voidReason);
    await checkBooking(0, 3_000_000);

    for (const grant of ["refund.create", "booking.get_all", "payment.read"]) {
      const restricted = await open(grant, "refunds");
      await restricted
        .getByRole("button", {
          name: created.code + " " + detail.bookingCode,
          exact: true,
        })
        .waitFor();
      assert.equal(
        await restricted
          .getByRole("button", { name: "Record refund", exact: true })
          .count(),
        0,
      );

      if (grant !== "booking.get_all") {
        await restricted.goto(
          `${origin}/en/dashboard/bookings?record=${bookingId}&mode=payments`,
        );
        const refundBalance = restricted.getByText("Available to refund", {
          exact: true,
        });

        if (grant === "payment.read") {
          await restricted
            .getByRole("dialog")
            .getByText("Booking " + booking.code, { exact: true })
            .waitFor();
          assert.equal(await refundBalance.count(), 0);
        } else {
          await refundBalance.waitFor();
          assert.equal(
            await restricted
              .getByRole("button", { name: "Record refund", exact: true })
              .count(),
            0,
          );
        }
      }

      await restricted.close();
    }

    for (let count = 0; count < 10; count++) {
      const result = await fetch(`${bff}/payments/refunds`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID(),
        },
        body: JSON.stringify({
          bookingId,
          amount: 1,
          method: "cash",
          reason: "booking_cancelled",
        }),
      });
      assert.equal(result.status, 201, await result.text());
    }

    await viewer.reload({ waitUntil: "domcontentloaded" });
    const secondPage = viewer.waitForResponse((response) =>
      response.url().includes("/payments/refunds/list?page=2&limit=10"),
    );
    await viewer.getByRole("button", { name: "Go to next page" }).click();
    const { items } = await (await secondPage).json();
    assert.ok(items.length > 0);
    await viewer
      .getByRole("button", {
        name: items[0].code + " " + items[0].bookingCode,
        exact: true,
      })
      .waitFor();

    const bankReference = "REFUND-BROWSER-" + randomUUID();
    const transfer = await fetch(`${bff}/payments/refunds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({
        bookingId,
        amount: 12_345,
        method: "transfer",
        reason: "booking_cancelled",
        bankReference,
        note: "Ghi chú nội bộ của phiếu đối chiếu",
      }),
    });
    assert.equal(transfer.status, 201);
    const transferRefund = await transfer.json();

    const search = viewer.getByRole("textbox", {
      name: /search by refund code/i,
    });
    const searchResponse = viewer.waitForResponse((response) => {
      const url = new URL(response.url());

      return (
        url.pathname.endsWith("/payments/refunds/list") &&
        url.searchParams.get("search") === bankReference &&
        url.searchParams.get("page") === "1"
      );
    });
    await search.fill(bankReference);
    const searchResult = await (await searchResponse).json();

    assert.equal(searchResult.total, 1);
    assert.equal(searchResult.items[0].refundId, transferRefund.refundId);
    await viewer
      .getByRole("button", {
        name: transferRefund.code + " " + transferRefund.bookingCode,
        exact: true,
      })
      .waitFor();
    assert.equal(await viewer.getByText(/^1 refund receipt$/).count(), 0);
    assert.equal(
      await viewer
        .locator("th")
        .and(viewer.getByText("Bank transaction reference", { exact: true }))
        .count(),
      0,
    );

    await viewer
      .getByRole("button", { name: "Refund method", exact: true })
      .click();
    const filteredResponse = viewer.waitForResponse((response) => {
      const url = new URL(response.url());

      return (
        url.pathname.endsWith("/payments/refunds/list") &&
        url.searchParams.get("search") === bankReference &&
        url.searchParams.get("method") === "cash"
      );
    });
    await viewer.getByRole("option", { name: /^Cash\b/ }).click();
    const filteredResult = await (await filteredResponse).json();

    assert.equal(filteredResult.total, 0);
    assert.deepEqual(filteredResult.items, []);
    await viewer.getByText("No matching results.", { exact: true }).waitFor();
    assert.equal(await viewer.getByText(/^0 refund receipts$/).count(), 0);

    const exporter = await open("reader", "refunds", "vi");
    const visibleColumn = (name) =>
      exporter.locator("th").and(exporter.getByText(name, { exact: true }));
    const exportButton = exporter.getByRole("button", {
      name: "Xuất các dòng đã chọn ra CSV",
    });
    const checkbox = (code) =>
      exporter.getByRole("checkbox", {
        name: `Chọn dòng · ${code}`,
        exact: true,
      });

    const firstExportPage = await fetch(
      `${bff}/payments/refunds/list?page=1&limit=10&locale=vi`,
      { headers: readerHeaders },
    );
    assert.equal(firstExportPage.status, 200);
    const { items: firstItems } = await firstExportPage.json();
    const firstItem = firstItems.find(
      ({ code }) => code === transferRefund.code,
    );
    const dropped = firstItems.find(({ code }) => code !== transferRefund.code);
    assert.ok(firstItem && dropped);

    await exporter
      .getByRole("button", {
        name: firstItem.code + " " + firstItem.bookingCode,
        exact: true,
      })
      .waitFor();
    assert.equal(await visibleColumn("Mã giao dịch ngân hàng").count(), 0);
    assert.equal(await visibleColumn("Thời điểm ghi nhận").count(), 0);
    assert.equal(await visibleColumn("Tên tour").count(), 0);
    assert.equal(await visibleColumn("Lý do hoàn").count(), 0);
    await checkbox(firstItem.code).check({ timeout: 10_000 });
    await checkbox(dropped.code).check();
    const secondExportPage = exporter.waitForResponse((response) =>
      response
        .url()
        .includes("/payments/refunds/list?page=2&limit=10&locale=vi"),
    );
    await exporter.getByRole("button", { name: "Đến trang sau" }).click();
    const secondExportResult = await secondExportPage;
    assert.equal(secondExportResult.status(), 200);
    const { items: secondItems } = await secondExportResult.json();
    const secondItem = secondItems.find(
      ({ method, voidedAt }) => method === "cash" && !voidedAt,
    );
    assert.ok(secondItem);
    await checkbox(secondItem.code).check();
    await exporter.getByRole("button", { name: "Đến trang trước" }).click();
    await checkbox(dropped.code).uncheck();
    assert.equal(await checkbox(firstItem.code).isChecked(), true);

    await exporter
      .getByRole("button", { name: "Hiển thị", exact: true })
      .click();
    await exporter
      .getByRole("menuitemcheckbox", { name: "Mã giao dịch ngân hàng" })
      .click();
    await exporter.keyboard.press("Escape");
    await visibleColumn("Mã giao dịch ngân hàng").waitFor();
    assert.equal(await visibleColumn("Thời điểm ghi nhận").count(), 0);

    await exporter
      .getByRole("button", { name: "Hiển thị", exact: true })
      .click();
    await exporter
      .getByRole("menuitemcheckbox", { name: "Thời điểm ghi nhận" })
      .click();
    await exporter
      .getByRole("menuitemcheckbox", { name: "Lý do hoàn" })
      .click();
    await exporter.keyboard.press("Escape");
    assert.equal(await visibleColumn("Tên tour").count(), 0);
    await visibleColumn("Thời điểm ghi nhận").waitFor();

    const downloading = exporter.waitForEvent("download");
    await exportButton.click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(), "refund-receipts.csv");
    const csv = await readFile(await download.path(), "utf8");
    assert.deepEqual(csv.split("\r\n"), [
      '\uFEFF"Mã phiếu / Mã đơn","Người đặt tour","Số tiền hoàn","Hình thức hoàn","Lý do hoàn","Trạng thái phiếu","Thời điểm thực trả","Người ghi nhận","Mã giao dịch ngân hàng","Thời điểm ghi nhận"',
      `"${firstItem.code} · ${firstItem.bookingCode}","${firstItem.customerName}","12345","Chuyển khoản","Hủy đơn đặt tour","Còn hiệu lực","${formatDateTime(firstItem.occurredAt)}","—","${bankReference}","${formatDateTime(firstItem.createdAt)}"`,
      `"${secondItem.code} · ${secondItem.bookingCode}","${secondItem.customerName}","${secondItem.amount}","Tiền mặt","Hủy đơn đặt tour","Còn hiệu lực","${formatDateTime(secondItem.occurredAt)}","—","","${formatDateTime(secondItem.createdAt)}"`,
    ]);

    const editor = await open("operator", "refunds", "vi");
    await editor
      .getByRole("checkbox", {
        name: `Chọn dòng · ${firstItem.code}`,
        exact: true,
      })
      .check();
    await editor
      .getByRole("button", {
        name: "Thao tác cho " + firstItem.code,
        exact: true,
      })
      .click();
    const voidLabel = "Hủy phiếu hoàn tiền";
    await editor
      .getByRole("menuitem", { name: voidLabel, exact: true })
      .click();
    const dialog = editor.getByRole("dialog", { name: voidLabel });
    await dialog.getByRole("textbox").fill(voidReason);
    await dialog.getByRole("button", { name: voidLabel }).click();
    await dialog.waitFor({ state: "hidden" });
    await editor
      .getByRole("button", {
        name: firstItem.code + " " + firstItem.bookingCode,
        exact: true,
      })
      .click();
    await editor
      .getByRole("dialog")
      .getByText(voidReason, { exact: true })
      .waitFor();
    await editor.keyboard.press("Escape");
    await editor.getByRole("button", { name: "Đến trang sau" }).click();
    await editor
      .getByRole("button", {
        name: secondItem.code + " " + secondItem.bookingCode,
        exact: true,
      })
      .waitFor();
    const exporting = editor.waitForEvent("download");
    await editor
      .getByRole("button", { name: "Xuất các dòng đã chọn ra CSV" })
      .click();
    const afterVoid = await readFile(await (await exporting).path(), "utf8");
    assert.ok(afterVoid.includes(firstItem.code));
    assert.ok(afterVoid.includes('"Đã hủy"'));

    const denied = await open("denied", "bookings");
    await denied
      .getByRole("heading", { name: "Bookings", exact: true })
      .waitFor();
    assert.equal(
      await denied.locator('a[href="/en/dashboard/refunds"]').count(),
      0,
    );
    await denied.goto(
      `${origin}/en/dashboard/refunds?record=${created.refundId}`,
    );
    assert.equal(new URL(denied.url()).pathname, "/en");
  },
);
