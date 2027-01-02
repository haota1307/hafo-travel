import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const timestamp = "2026-01-01T21:00:00Z";

function code(index) {
  return "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
}

function list(url) {
  const transactions = url.pathname === "/payments/transactions";
  const page = Number(url.searchParams.get("page"));
  const limit = Number(url.searchParams.get("limit"));
  const items = Array.from({ length: 11 }, (_, index) => {
    const common = {
      paymentId: code(index),
      paymentCode: "DH" + index,
      bookingCode: "DT" + index,
      referenceId: code(index),
      customerName: 'Nguyễn, "An" ' + index,
      amount: 1250000,
      method: "transfer",
    };

    return transactions
      ? {
          ...common,
          transactionId: code(index),
          providerTransactionId: String(index),
          occurredAt: timestamp,
          status: "MATCHED",
          bankCode: "VCB",
          accountNumber: "private",
          content: "private",
        }
      : {
          ...common,
          collectionId: code(index),
          paymentType: "deposit",
          createdAt: timestamp,
          createdBy: "payment-creator",
          expiresAt: "2026-01-01T21:15:00Z",
          status: "PENDING",
          description: "private",
        };
  });

  return {
    [transactions ? "transactions" : "payments"]: items.slice(
      (page - 1) * limit,
      page * limit,
    ),
    total: items.length,
  };
}

async function paymentsBrowser(t, respond, grants = () => []) {
  const bff = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    let data = null;

    if (url.pathname === "/user/me") {
      data = {
        permissions: [
          "UI:dashboard",
          "UI:dashboard/payments",
          "UI:dashboard/transactions",
          "payment.read",
          ...grants(),
        ],
        user: {
          userId: "operator",
          email: "operator@example.test",
          fullName: "Test operator",
          roles: [{ id: "68a3f2f1b3e811435a8ad006", name: "operator" }],
        },
      };
    } else {
      data = await respond(url, request);
    }

    if (Buffer.isBuffer(data)) {
      response.writeHead(200, { "Content-Type": "image/png" });
      response.end(data);

      return;
    }

    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
  });
  const origin = await startNext(t, await listen(bff, t));
  const { chromium } = createRequire(import.meta.url)(playwrightModule);
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page
    .context()
    .addCookies([
      { name: "session_access", value: "test.access.token", url: origin },
    ]);

  const response = await page.request.get(
    origin + "/api/backend/payments?page=1&limit=10",
    { timeout: 120000 },
  );

  assert.equal(response.status(), 200);
  assert.equal((await response.json()).data.total, 11);

  return { page, origin };
}

test(
  "each payments page exports across pages and only editors can cancel selected requests once",
  {
    skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome",
  },
  async (t) => {
    const cancellations = [];
    let editor = false;
    const { page, origin } = await paymentsBrowser(
      t,
      async (url, request) => {
        if (
          url.pathname === "/payments/bulk-cancel" &&
          request.method === "POST"
        ) {
          let body = "";

          for await (const chunk of request) {
            body += chunk;
          }

          cancellations.push(JSON.parse(body));

          return {
            results: [
              { paymentId: code(0), cancelled: true },
              { paymentId: code(1), cancelled: false },
              { paymentId: code(10), cancelled: true },
            ],
          };
        }

        if (
          url.pathname === "/user/internal" &&
          url.searchParams.getAll("userIds").includes("payment-creator")
        ) {
          return [
            {
              userId: "payment-creator",
              fullName: "Thu Hà",
              email: "creator@example.test",
              role: { id: "68a3f2f1b3e811435a8ad006", name: "operator" },
              status: "active",
              accessProtected: false,
              createdAt: timestamp,
              updatedAt: timestamp,
            },
          ];
        }

        if (["/payments", "/payments/transactions"].includes(url.pathname)) {
          return list(url);
        }

        return null;
      },
      () => [
        "UI:dashboard/users",
        "user.get_all",
        ...(editor ? ["payment.cancel"] : []),
      ],
    );
    await page.goto(origin + "/vi/dashboard/payments", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const check = (id) =>
      page.getByRole("checkbox", { name: "Chọn dòng · " + id, exact: true });
    const toolbar = (count) =>
      page.getByRole("toolbar", {
        name: "Thao tác hàng loạt cho " + count + " mục đã chọn",
      });

    await check("DH0")
      .click({ timeout: 25000 })
      .catch(async (cause) => {
        throw new Error(await page.locator("body").innerText(), { cause });
      });
    await toolbar(1).waitFor({ timeout: 5000 });
    const cancel = button("Hủy yêu cầu đã chọn");

    assert.equal(await cancel.count(), 0);
    await page
      .getByRole("link", { name: "Giao dịch nhận tiền", exact: true })
      .click();
    await page.waitForURL("**/vi/dashboard/transactions");
    await check(code(0)).waitFor();
    assert.equal(await page.getByRole("tab").count(), 0);
    assert.equal(await toolbar(1).count(), 0);

    for (const receipts of [true, false]) {
      if (receipts) {
        await check(code(0)).click();
      } else {
        await page
          .getByRole("link", { name: "Yêu cầu thanh toán", exact: true })
          .click();
        await check("DH0").check();
      }

      await button("Đến trang sau").click();
      await check(receipts ? code(10) : "DH10").click();
      await toolbar(2).waitFor();
      await button("Đến trang trước").click();
      const first = check(receipts ? code(0) : "DH0");
      await first.click();
      await toolbar(1).waitFor();
      await first.click();
      await toolbar(2).waitFor();

      await button("Hiển thị").click();
      await page.getByRole("menuitemcheckbox", { name: "Phương thức" }).click();
      await page
        .getByRole("menuitemcheckbox", {
          name: receipts ? "Ngân hàng" : "Người tạo",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");

      if (!receipts) {
        await page
          .getByRole("cell", { name: "Thu Hà", exact: true })
          .first()
          .waitFor();
      }

      const download = page.waitForEvent("download");
      await button("Xuất các dòng đã chọn ra CSV").click();
      const file = await download;
      const contents = await readFile(await file.path(), "utf8");

      const [header, ...rows] = contents.split("\r\n");
      assert.deepEqual(
        [header, ...rows.sort()],
        receipts
          ? [
              '\uFEFF"Mã giao dịch","Mã thanh toán / Mã đơn","Người đặt","Số tiền thực nhận","Thời gian nhận","Trạng thái đối soát","Ngân hàng"',
              ...[0, 10].map(
                (i) =>
                  `"${code(i)}","DH${i} · DT${i}","Nguyễn, ""An"" ${i}","1250000","04:00 02/01/2026","Đã khớp","VCB"`,
              ),
            ]
          : [
              '\uFEFF"Mã thanh toán / Mã đơn","Người đặt","Loại thanh toán","Số tiền","Ngày tạo","Trạng thái","Người tạo"',
              ...[0, 10].map(
                (i) =>
                  `"DH${i} · DT${i}","Nguyễn, ""An"" ${i}","Đặt cọc","1250000","04:00 02/01/2026","Chờ thanh toán","Thu Hà"`,
              ),
            ],
      );
      assert.equal(await toolbar(2).count(), 0);
    }

    editor = true;
    await page.reload({ waitUntil: "domcontentloaded" });
    await check("DH0").waitFor();
    await page
      .getByRole("link", { name: "Giao dịch nhận tiền", exact: true })
      .click();
    await check(code(0)).click();
    await toolbar(1).waitFor();
    assert.equal(await cancel.count(), 0);

    await page
      .getByRole("link", { name: "Yêu cầu thanh toán", exact: true })
      .click();
    await check("DH0").click();
    await check("DH1").click();
    await button("Đến trang sau").click();
    await check("DH10").click();
    await toolbar(3).waitFor();
    await cancel.click({ timeout: 5000 });

    const dialog = page.getByRole("dialog");
    const confirm = dialog.getByRole("button", { name: "Hủy yêu cầu đã chọn" });
    const reason = dialog.getByRole("textbox", { name: /Lý do hủy/ });

    await reason.fill("   ");
    assert.equal(await confirm.isDisabled(), true);
    await page.keyboard.press("Escape");
    await button("Bỏ thay đổi").click();
    await dialog.waitFor({ state: "hidden" });
    assert.deepEqual(cancellations, []);

    await cancel.click();
    await reason.fill("Đổi cách thu");
    await confirm.click();
    await page
      .getByText("Đã hủy 2 yêu cầu. Không thể hủy 1 yêu cầu.")
      .first()
      .waitFor({ timeout: 5000 });
    assert.deepEqual(cancellations, [
      { paymentIds: [code(0), code(1), code(10)], reason: "Đổi cách thu" },
    ]);
  },
);

test(
  "row menus expose pending QR actions and only authorized links to related records",
  { skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome" },
  async (t) => {
    let permissions = [];
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const { page, origin } = await paymentsBrowser(
      t,
      (url) => {
        if (url.pathname === "/payments/" + code(0) + "/qr") {
          return image;
        }

        if (url.pathname === "/payments/transactions") {
          const data = list(url);
          delete data.transactions[1]?.paymentId;

          return data;
        }

        const data = list(new URL("/payments?page=1&limit=10", url));
        Object.assign(data.payments[0], {
          expiresAt: "2099-01-01T21:15:00Z",
          bankTransfer: {
            bankCode: "VCB",
            accountNumber: "001234",
            accountName: "AN",
            transferContent: "DH0",
            qrCodeUrl: "/qr",
          },
        });
        data.payments[1].status = "EXPIRED";
        data.payments[1].bankTransfer = data.payments[0].bankTransfer;

        return url.pathname === "/payments/" + code(0)
          ? data.payments[0]
          : data;
      },
      () => permissions,
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.copied = value;
          },
        },
      });
    });
    await page.goto(origin + "/vi/dashboard/payments", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    const menu = (id) =>
      page.getByRole("button", { name: "Xem chi tiết " + id, exact: true });
    const item = (name) => page.getByRole("menuitem", { name, exact: true });

    await menu("DH0").click();
    await item("Xem mã QR").waitFor({ timeout: 3000 });
    assert.equal(await item("Xem đơn đặt tour").count(), 0);
    await item("Sao chép thông tin chuyển khoản").click();
    await page
      .getByText("Đã sao chép thông tin chuyển khoản.")
      .first()
      .waitFor();
    assert.equal(
      await page.evaluate(() => window.copied),
      "VCB\n001234\nAN\n1250000 VND\nDH0",
    );
    await menu("DH0").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      item("Tải mã QR").click(),
    ]);
    assert.deepEqual(await readFile(await download.path()), image);
    await menu("DH0").click();
    await item("Xem mã QR").click();
    await page.getByRole("timer").waitFor();
    await page.getByRole("img", { name: "Mã QR chuyển khoản" }).waitFor();
    await page.keyboard.press("Escape");
    await menu("DH1").click();

    for (const name of [
      "Xem mã QR",
      "Tải mã QR",
      "Sao chép thông tin chuyển khoản",
    ]) {
      assert.equal(await item(name).count(), 0);
    }

    permissions = ["UI:dashboard/bookings", "booking.get_all"];
    await page.reload({ waitUntil: "domcontentloaded" });
    await menu("DH0").click();
    const booking = "/vi/dashboard/bookings?record=" + code(0);
    assert.equal(await item("Xem đơn đặt tour").getAttribute("href"), booking);
    await page.keyboard.press("Escape");
    await page
      .getByRole("link", { name: "Giao dịch nhận tiền", exact: true })
      .click();
    await menu(code(0)).click();
    assert.equal(await item("Xem đơn đặt tour").getAttribute("href"), booking);
    assert.equal(
      await item("Xem yêu cầu thanh toán").getAttribute("href"),
      "/vi/dashboard/payments?record=" + code(0),
    );
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "hidden" });
    await menu(code(1)).click();
    await page.getByRole("menu").waitFor();
    assert.equal(await item("Xem đơn đặt tour").count(), 0);
    assert.equal(await item("Xem yêu cầu thanh toán").count(), 0);
  },
);

test(
  "pending QR checks stop on close, resume until payment, and only visible payment lists refresh",
  { skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome" },
  async (t) => {
    let reads = 0;
    let status = "PENDING";
    const detail = "/payments/" + code(0);
    const { page, origin } = await paymentsBrowser(t, (url) => {
      if (url.pathname === detail) {
        const record = list(new URL("/payments?page=1&limit=1", url))
          .payments[0];

        return {
          ...record,
          status,
          bankTransfer: {
            bankCode: "VCB",
            accountNumber: "001234",
            accountName: "AN",
            transferContent: "DH0",
            qrCodeUrl: "/qr",
          },
        };
      }

      if (url.pathname === "/payments") {
        const data = list(url);
        data.payments[0].status = status;

        return data;
      }

      return url.pathname === "/payments/transactions" ? list(url) : null;
    });
    const requests = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      const path = url.pathname.replace("/api/backend", "");

      if (path === detail) {
        reads++;
      } else if (
        path === "/payments/transactions/sync" ||
        (["/payments", "/payments/transactions"].includes(path) &&
          url.searchParams.get("limit") !== "1")
      ) {
        requests.push(request.method() + " " + path);
      }
    });

    const start = Date.parse(timestamp);
    await page.clock.install({ time: new Date(start - 120_000) });
    await page.goto(origin + "/vi/dashboard/payments", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    const row = page.getByRole("row").filter({ hasText: "DH0" });
    const open = row.getByRole("button", { name: /^DH0/ });
    const timer = page.getByRole("timer");
    const sheet = page.getByRole("dialog");
    const waitForDetail = () =>
      page.waitForResponse((response) => response.url().endsWith(detail), {
        timeout: 5000,
      });

    await open.waitFor({ timeout: 60000 }).catch(async (cause) => {
      throw new Error(await page.locator("body").innerText(), { cause });
    });
    await page.clock.pauseAt(new Date(start));
    await Promise.all([waitForDetail(), open.click()]);
    await page.clock.runFor(40);
    await timer.waitFor({ timeout: 3000 });
    assert.match(await timer.innerText(), /15:00/);
    const initialReads = reads;
    await page.clock.runFor(4959);
    assert.equal(reads, initialReads);
    assert.match(await timer.innerText(), /14:56/);
    await Promise.all([waitForDetail(), page.clock.runFor(41)]);
    await page.keyboard.press("Escape");
    await page.clock.runFor(6000);
    await sheet.waitFor({ state: "hidden", timeout: 3000 });
    assert.equal(reads, initialReads + 1);
    await Promise.all([waitForDetail(), open.click()]);
    await page.clock.runFor(60);
    await timer.waitFor({ timeout: 3000 });
    assert.match(await timer.innerText(), /14:49/);
    const beforePayment = reads;
    status = "SUCCEEDED";
    await Promise.all([waitForDetail(), page.clock.runFor(5000)]);
    await page.clock.runFor(100);
    await page
      .getByText(/Đã nhận tiền.*DH0/)
      .first()
      .waitFor({ timeout: 3000 });
    assert.equal(await timer.count(), 0);
    await page.clock.runFor(10000);
    assert.equal(reads, beforePayment + 1);
    await page.keyboard.press("Escape");
    await page.clock.runFor(400);
    await sheet.waitFor({ state: "hidden", timeout: 3000 });
    assert.match(await row.innerText(), /Thành công/);

    const waitForList = (path, timeout = 5000) =>
      page.waitForResponse(
        (response) => {
          const url = new URL(response.url());

          return (
            url.pathname === "/api/backend" + path &&
            url.searchParams.get("limit") === "10"
          );
        },
        { timeout },
      );

    requests.length = 0;
    await Promise.all([waitForList("/payments"), page.clock.runFor(30_000)]);
    assert.deepEqual(requests, ["GET /payments"]);
    const [transactions] = await Promise.all([
      waitForList("/payments/transactions", 30_000),
      page
        .getByRole("link", { name: "Giao dịch nhận tiền", exact: true })
        .click(),
    ]);
    await transactions.finished();
    await page.clock.runFor(40);
    await page.getByRole("button", { name: code(0), exact: true }).waitFor();

    requests.length = 0;
    await page.clock.runFor(29_959);
    assert.deepEqual(requests, []);
    await Promise.all([
      waitForList("/payments/transactions"),
      page.clock.runFor(51),
    ]);
    assert.deepEqual(requests, ["GET /payments/transactions"]);
    await page
      .getByRole("link", { name: "Tổng quan", exact: true })
      .first()
      .click();
    await page.waitForURL("**/vi/dashboard");
    await page.clock.runFor(61_000);
    assert.equal(reads, beforePayment + 1);
    assert.deepEqual(requests, ["GET /payments/transactions"]);
  },
);
