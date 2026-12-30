import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const bff = process.env.SAGA_BROWSER_BFF;
const departure = process.env.SAGA_BROWSER_DEPARTURE;

test(
  "Saga readers can filter and page through Booking runs",
  { skip: !(playwrightModule && bff && departure) },
  async (t) => {
    const requests = [];
    const server = createServer(async (request, response) => {
      const role = request.headers.authorization?.split(".")[1];
      const userId = "saga-" + role;
      const url = new URL(request.url, bff);
      let data = null;
      let status = 200;

      if (url.pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/sagas",
            ...(role !== "denied" ? ["saga.read"] : []),
            ...(role === "operator"
              ? ["UI:dashboard/bookings", "booking.get_all"]
              : []),
            ...(["retry", "resolver"].includes(role)
              ? [
                  "UI:dashboard/payments",
                  "payment.read",
                  "payment.sync",
                  role === "retry" ? "saga.retry" : "saga.resolve",
                ]
              : []),
          ],
          user: {
            userId,
            email: userId + "@example.test",
            fullName: userId,
            roles: [{ id: role, name: role }],
          },
        };
      }
      if (url.pathname === "/sagas" || url.pathname.startsWith("/sagas/")) {
        requests.push(url.searchParams);
        const body = [];

        for await (const chunk of request) {
          body.push(chunk);
        }

        const result = await fetch(url, {
          method: request.method,
          body: body.length ? Buffer.concat(body) : undefined,
          headers: {
            "Content-Type": "application/json",
            "x-test-actor": userId,
            ["x-" + (role === "denied" ? "deny" : role)]: "1",
          },
        });

        status = result.status;
        data = await result.json();
      }

      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: status, message: "OK", data }));
    });

    const origin = await startNext(t, await listen(server, t));
    const browser = await require(playwrightModule).chromium.launch({
      channel: "chrome",
    });

    t.after(() => browser.close());

    async function open(role, query = "") {
      const context = await browser.newContext({
        viewport: { width: 1366, height: 900 },
      });

      await context.addCookies([
        {
          name: "session_access",
          value: "test." + role + ".token",
          url: origin,
        },
      ]);
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date("2029-12-03T03:00:00Z"));
      await page.goto(origin + "/en/dashboard/sagas" + query, {
        timeout: 120000,
        waitUntil: "domcontentloaded",
      });
      page.setDefaultTimeout(15000);

      return page;
    }

    const reader = await open("reader");

    await reader
      .getByRole("link", { name: "Saga management" })
      .first()
      .waitFor();
    await reader.getByText(departure, { exact: true }).first().waitFor();
    await reader.getByRole("button", { name: "Go to next page" }).click();
    await reader.locator("tbody tr").nth(3).waitFor({ state: "detached" });
    await reader.getByText("Awaiting confirmation").first().waitFor();

    assert.equal(requests.at(-1).get("page"), "2");
    const input = reader.getByPlaceholder(
      "Saga, booking, departure or payment code",
    );

    await input.fill(departure);

    for (const [label, value] of [
      ["Workflow", "Booking checkout"],
      ["Status", "Waiting"],
    ]) {
      await reader.getByRole("button", { name: label, exact: true }).click();
      await reader.getByRole("option", { name: new RegExp(value) }).click();
      await reader.keyboard.press("Escape");
    }

    await reader.getByRole("button", { name: "Updated", exact: true }).click();
    await reader.locator('button[data-day="12/3/2029"]').first().click();
    await reader.locator('button[data-day="12/4/2029"]').first().click();
    await reader.getByRole("button", { name: "Apply", exact: true }).click();
    await reader.getByText(departure, { exact: true }).first().waitFor();

    assert.deepEqual(Object.fromEntries(requests.at(-1)), {
      page: "1",
      limit: "10",
      search: departure,
      names: "BookingCheckoutSaga",
      statuses: "waiting",
      from: "2029-12-02T17:00:00.000Z",
      to: "2029-12-04T16:59:59.999Z",
    });
    const row = reader.locator("tbody tr").first();
    const id = (await row.innerText()).match(/[\da-f-]{36}/)[0];
    const query = "?record=" + id;

    await row.getByRole("button", { name: /Booking checkout/ }).click();
    const sheet = reader.getByRole("dialog");
    await sheet.getByText(id, { exact: true }).waitFor();
    await sheet.getByText("Awaiting confirmation", { exact: true }).waitFor();
    await sheet.getByText("Payment", { exact: true }).first().waitFor();
    assert.equal(await sheet.getByRole("link").count(), 0);
    assert.equal(new URL(reader.url()).search, query);
    await reader.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    assert.equal(new URL(reader.url()).search, "");
    assert.equal(await input.inputValue(), departure);

    const operator = await open("operator", query);
    const direct = operator.getByRole("dialog");
    await direct.getByText(id, { exact: true }).waitFor();
    const href = await direct.getByRole("link").getAttribute("href");
    assert.match(href, /dashboard\/bookings\?record=[\da-f-]{36}/);

    await input.fill("missing-code");
    await reader.getByText("No matching results.").waitFor();
    const count = requests.length;
    const denied = await open("denied", query);

    await denied.waitForURL(origin + "/en");
    assert.equal(
      await denied.getByRole("link", { name: "Saga management" }).count(),
      0,
    );
    assert.equal(requests.length, count);

    const sync = "?record=" + process.env.SAGA_BROWSER_SYNC;
    const checkout = "?record=" + process.env.SAGA_BROWSER_CHECKOUT;
    const retry = await open("retry", sync);
    const retrySheet = retry.getByRole("dialog");
    const retryButton = { name: "Retry step", exact: true };
    const verify = { name: "Verify with Payment", exact: true };
    const confirm = { name: "Confirm outcome", exact: true };

    await reader.goto(origin + "/en/dashboard/sagas" + sync);
    await sheet.getByText("No interventions yet.").waitFor();
    assert.equal(await sheet.getByRole("button", retryButton).count(), 0);
    const second = await open("retry", sync);
    const stale = second.getByRole("dialog");

    await stale.getByRole("button", retryButton).click();
    await stale.getByLabel("Reason").fill("Concurrent retry");
    await retrySheet.getByRole("button", retryButton).click();
    await retrySheet.getByRole("button", retryButton).click();
    await retrySheet.getByText("Enter a reason for this action.").waitFor();
    await retrySheet.getByLabel("Reason").fill("Service restored");
    await retrySheet.getByRole("button", retryButton).click();
    await retrySheet.getByText("Service restored").waitFor();
    assert.equal(await retrySheet.getByRole("button", retryButton).count(), 0);
    await stale.getByRole("button", retryButton).click();
    await stale.getByText("Service restored").waitFor();
    assert.equal(await stale.getByRole("button", retryButton).count(), 0);

    await retry.goto(origin + "/en/dashboard/sagas" + checkout);
    await retrySheet.getByText("No interventions yet.").waitFor();
    assert.equal(await retrySheet.getByRole("button", verify).count(), 0);
    const resolver = await open("resolver", checkout);
    const payment = resolver.getByRole("dialog");
    await payment.getByRole("button", verify).click();
    assert.equal(await payment.getByRole("button", confirm).count(), 0);
    await payment.getByLabel("Reason").fill("Check original request");
    await payment.getByRole("button", verify).click();
    await payment.getByRole("button", confirm).click();
    await payment.getByLabel("Reason").fill("Verified request");
    await payment.getByRole("button", confirm).click();
    await payment.getByText("Verified request").waitFor();
    assert.equal(await payment.getByRole("button", confirm).count(), 0);
  },
);
