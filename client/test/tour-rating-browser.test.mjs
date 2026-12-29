import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "visitors can combine dates, price ranges and ratings on desktop and mobile",
  { skip: !playwrightModule },
  async (t) => {
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      const data =
        pathname === "/public/tours"
          ? {
              items: [
                {
                  slug: "mountain",
                  publicPath: "/retreats/mountain-12",
                  title: ["Mountain"],
                  averageRating: 4.5,
                  reviewCount: 2,
                },
              ],
              total: 13,
            }
          : pathname === "/public/tours/search/options"
            ? { destinations: [], durations: [], locations: [], titles: [] }
            : null;

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, message: "OK", data }));
    });
    const origin = await startNext(t, await listen(bff, t));
    const { chromium } = createRequire(import.meta.url)(playwrightModule);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const link = (name) => page.getByRole("link", { name, exact: true });

    async function open(path) {
      await Promise.all([
        page.waitForResponse("**/public/tours/search/options?**", {
          timeout: 120_000,
        }),
        page.goto(origin + path, {
          timeout: 120_000,
          waitUntil: "domcontentloaded",
        }),
      ]);
    }

    await open("/vi/retreats");
    await page.getByText("2 đánh giá", { exact: true }).waitFor();
    await button("Khởi hành").click();
    const months = page.locator('[data-slot="calendar"] [role="grid"]');
    await months.nth(1).waitFor({ timeout: 5000 });
    assert.equal(await months.count(), 2);
    const day = (month, date) =>
      months.nth(month).getByRole("button").filter({ hasText: date });

    await day(0, /^15$/).click();
    await day(1, /^18$/).click();
    await button("Áp dụng").click();
    await page.waitForURL(/departureFrom=.*-15&departureTo=.*-18$/);
    await button("Mức giá").click();
    await button("3 – 5 triệu").click();
    const min = page.getByLabel("Giá từ", { exact: true });
    const max = page.getByLabel("Giá đến", { exact: true });
    assert.equal(await min.inputValue(), "3000000");
    assert.equal(await max.inputValue(), "5000000");
    await max.fill("2500000");
    assert.equal(await button("Áp dụng").isDisabled(), true);
    await max.fill("4500000");
    await button("Áp dụng").click();
    await page.waitForURL(/maxPrice=4500000/);
    const combined = new URL(page.url()).searchParams;
    assert.equal(combined.get("minPrice"), "3000000");
    assert.ok(combined.get("departureTo").endsWith("-18"));
    await link("Xóa tất cả").click();
    await page.waitForURL(origin + "/vi/retreats");
    await button("Đánh giá").click();
    await button("Từ 4 sao").click();
    await button("Áp dụng").click();
    await page.waitForURL("**/vi/retreats?minRating=4");
    await button("Sắp xếp").click();
    await button("Đánh giá cao nhất").click();
    await button("Áp dụng").click();
    const query = "?minRating=4&sort=rating-desc";
    await page.waitForURL(origin + "/vi/retreats" + query);
    await page.getByLabel("Trang sau", { exact: true }).click();
    await page.waitForURL(origin + "/vi/retreats" + query + "&page=2");
    await page.goBack();
    await link("Bỏ Từ 4 sao").click();
    await page.waitForURL("**/vi/retreats?sort=rating-desc");
    await link("Xóa tất cả").click();
    await page.waitForURL(origin + "/vi/retreats");

    await page.setViewportSize({ width: 360, height: 740 });
    await open("/en/retreats" + query);
    await button("Filters").click();
    await months.first().waitFor();
    assert.equal(await months.count(), 1);
    await button("Up to 3M").click();
    assert.equal(
      await page.getByLabel("Max price", { exact: true }).inputValue(),
      "3000000",
    );
    await button("Up to 3M").click();
    assert.equal(
      await button("4 stars & up").getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await button("Highest rated").getAttribute("aria-pressed"),
      "true",
    );
    await button("5 stars").click();
    await button("Apply").click();
    await page.waitForURL("**/en/retreats?minRating=5&sort=rating-desc");
    await link("Remove 5 stars").click();
    await page.waitForURL("**/en/retreats?sort=rating-desc");
    await link("Clear all").click();
    await page.waitForURL(origin + "/en/retreats");
  },
);
