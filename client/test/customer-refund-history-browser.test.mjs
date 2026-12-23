import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const bff = process.env.REFUND_BROWSER_BFF;
const noticeLink = process.env.CUSTOMER_REFUND_LINK;
const refundId = process.env.CUSTOMER_REFUND_ID;
const refundCode = process.env.CUSTOMER_REFUND_CODE;
const ownerEmail = process.env.CUSTOMER_REFUND_OWNER_EMAIL;
const contactEmail = process.env.CUSTOMER_REFUND_CONTACT_EMAIL;

test(
  "a refund notification opens the linked customer's history before and after voiding",
  { skip: !(playwrightModule && bff && noticeLink && refundId && refundCode) },
  async (t) => {
    const sessionServer = createServer(async (request, response) => {
      const userId = request.headers.authorization?.split(".")[1];

      if (request.url === "/user/me" || request.url === "/site-settings") {
        const data =
          request.url === "/site-settings"
            ? null
            : {
                permissions: [],
                user: {
                  userId,
                  email: userId === "customer-a" ? ownerEmail : contactEmail,
                  fullName: "Refund fixture customer",
                  roles: [{ id: "customer-role", name: "customer" }],
                },
              };

        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));

        return;
      }

      const result = await fetch(`${bff}${request.url}`, {
        headers: { "x-test-actor": userId, "x-test-only": "none" },
      });

      response.writeHead(result.status, { "Content-Type": "application/json" });
      response.end(await result.text());
    });
    const origin = await startNext(t, await listen(sessionServer, t));
    const { pathname } = new URL(noticeLink);
    const { chromium } = require(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());

    async function open(userId) {
      const context = await browser.newContext();
      await context.addCookies([
        { name: "session_access", value: `test.${userId}.token`, url: origin },
      ]);
      const page = await context.newPage();

      await page.goto(new URL(pathname, origin).href, {
        timeout: 120_000,
        waitUntil: "domcontentloaded",
      });

      return page;
    }

    const owner = await open("customer-a");
    const history = owner.getByRole("region", { name: "Lịch sử hoàn tiền" });
    await history.getByText("Đã hoàn một phần", { exact: true }).waitFor();
    await history.getByText(refundCode, { exact: true }).waitFor();
    await history.getByText("Tiền mặt", { exact: true }).waitFor();

    const other = await open("customer-b");
    await other.getByText("Không tìm thấy đơn đặt tour.").waitFor();
    assert.equal(await other.getByText(refundCode, { exact: true }).count(), 0);

    const voided = await fetch(`${bff}/payments/refunds/${refundId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Internal fixture refund correction" }),
    });
    assert.equal(voided.status, 200);

    const detailPath = pathname.replace(/^\/vi/, "");
    const deadline = Date.now() + 10_000;

    while (true) {
      const detail = await fetch(`${bff}${detailPath}?locale=vi`, {
        headers: { "x-test-actor": "customer-a", "x-test-only": "none" },
      });

      assert.equal(detail.status, 200);

      if ((await detail.json()).refundStatus === "not_refunded") {
        break;
      }

      assert.ok(Date.now() < deadline, "The refund void reached the booking");
      await setTimeout(200);
    }

    await owner.reload({ waitUntil: "domcontentloaded" });
    await history.getByText("Chưa hoàn tiền", { exact: true }).waitFor();
    assert.equal(
      await history.getByText(refundCode, { exact: true }).count(),
      0,
    );
  },
);
