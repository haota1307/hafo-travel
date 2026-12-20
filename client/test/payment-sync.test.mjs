import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "sync rejects a reversed range and keeps the Vietnam time range on retry before refreshing receipts and the review count",
  { skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome" },
  async (t) => {
    const requests = [];
    const receipt = {
      transactionId: "00000000-0000-4000-8000-000000000020",
      providerTransactionId: "20",
      occurredAt: "2026-12-19T02:03:04Z",
      amount: 1_000_000,
      status: "RECONCILIATION_REQUIRED",
      bankCode: "VCB",
      accountNumber: "0012345678",
      content: "Deposit",
      method: "transfer",
    };
    const bff = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = null;
      let statusCode = 200;

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/transactions",
            "payment.read",
            "payment.sync",
          ],
          user: {
            userId: "operator",
            email: "operator@example.test",
            fullName: "Test operator",
            roles: [{ id: "68a3f2f1b3e811435a8ad006", name: "operator" }],
          },
        };
      } else if (
        pathname === "/payments/transactions/sync" &&
        request.method === "POST"
      ) {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        requests.push(JSON.parse(body));
        statusCode = requests.length === 1 ? 503 : 200;
        data = { processed: 1 };
      } else if (pathname === "/payments/transactions") {
        const transactions = requests.length > 1 ? [receipt] : [];
        data = { transactions, total: transactions.length };
      } else if (pathname === "/payments") {
        data = { payments: [], total: 0 };
      }

      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message: "Test", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage({ timezoneId: "UTC" });
    await page
      .context()
      .addCookies([
        { name: "session_access", value: "test.access.token", url: origin },
      ]);
    await page.request.get(
      origin + "/api/backend/payments/transactions?page=1&limit=10",
      { timeout: 120000 },
    );
    await page.goto(origin + "/vi/dashboard/payments?tab=transactions", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await page.waitForURL("**/vi/dashboard/transactions");
    await page.getByText("Chưa có giao dịch nhận tiền.").waitFor();
    await page
      .getByRole("heading", { name: "Giao dịch nhận tiền", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Đồng bộ giao dịch" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Đồng bộ giao dịch",
      exact: true,
    });
    await dialog.waitFor({ timeout: 5000 });
    const confirm = dialog.getByRole("button", { name: "Đồng bộ giao dịch" });
    await dialog.getByLabel(/Giờ bắt đầu/).fill("09:00:00");
    await dialog.getByLabel(/Giờ kết thúc/).fill("08:00:00");
    await dialog.getByText(/trước thời điểm bắt đầu/).waitFor();
    assert.equal(await confirm.isDisabled(), true);
    assert.deepEqual(requests, []);

    await dialog.getByLabel(/Giờ kết thúc/).fill("10:00:00");
    await confirm.click();
    await dialog.getByText(/Không thể đồng bộ/).waitFor();
    await confirm.click();
    await dialog.waitFor({ state: "hidden" });
    await page
      .getByText(receipt.transactionId, { exact: true })
      .first()
      .waitFor();
    await page.getByText("1 cần đối soát").waitFor();
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[0], requests[1]);
    assert.match(requests[0].from, /T09:00:00\+07:00$/);
    assert.match(requests[0].to, /T10:00:00\+07:00$/);
  },
);
