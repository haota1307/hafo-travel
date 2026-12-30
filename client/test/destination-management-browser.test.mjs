import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "destinations show empty notes and confirm discarding changes on desktop and mobile",
  { skip: !playwrightModule },
  async (t) => {
    const destination = {
      id: "7a6da105-a420-4487-92bf-5dc72afddcd0",
      nameVi: "Hồ Tây",
      nameEn: "West Lake",
      description: "",
      active: true,
      usageCount: 1,
    };
    const tour = {
      id: "b597aca8-f148-49c6-a0bb-36944720546e",
      title: "Dạo phố",
      locale: "vi",
    };
    let canViewTours = true;
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/catalogs",
            "destination.get_all",
            "destination.create",
            "destination.update",
            ...(canViewTours ? ["UI:dashboard/tours", "tour.get_all"] : []),
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (pathname === "/destinations") {
        data = { items: [destination] };
      } else if (pathname === `/destinations/${destination.id}/usage`) {
        data = { total: 1, items: canViewTours ? [tour] : [] };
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
    const url = origin + "/vi/dashboard/catalogs";
    const button = (name) => page.getByRole("button", { name, exact: true });
    const usage = button("Đang sử dụng Hồ Tây (1)");

    await context.request.get(origin + "/api/backend/destinations", {
      timeout: 120_000,
    });
    await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
    await button(destination.nameVi).waitFor({ timeout: 90_000 });
    assert.equal(await page.locator("tbody td").nth(3).textContent(), "");
    page.setDefaultTimeout(7000);
    await page.getByRole("checkbox", { name: "Chọn dòng · Hồ Tây" }).click();
    await button("Cập nhật trạng thái").click();
    await page.getByRole("menuitem", { name: "Ngừng sử dụng" }).waitFor();
    assert.equal(
      await page.getByRole("menuitem", { name: "Kích hoạt" }).count(),
      0,
    );
    await page.keyboard.press("Escape");
    assert.equal(await button("Xóa các mục đã chọn").count(), 0);
    await button("Bỏ chọn").click();
    await usage.click();
    const link = page.getByRole("link", { name: tour.title });
    assert.equal(
      await link.getAttribute("href"),
      `/vi/dashboard/tours/${tour.id}?mode=view&language=vi`,
    );
    await page.keyboard.press("Escape");
    await link.waitFor({ state: "hidden" });

    canViewTours = false;
    await page.reload();
    await usage.click();
    await page
      .getByText("Bạn không có quyền xem chi tiết nơi sử dụng.")
      .waitFor();
    assert.equal(await link.count(), 0);
    await page.keyboard.press("Escape");

    await button(destination.nameVi).click();
    const sheet = page
      .getByRole("dialog")
      .and(
        page.locator(
          '[data-slot="sheet-content"], [data-slot="dialog-content"]',
        ),
      );
    await button("Chỉnh sửa").click();
    assert.equal(
      await sheet.evaluate(
        (node) =>
          node.offsetLeft + node.offsetWidth === window.innerWidth &&
          node.offsetLeft > 0,
      ),
      true,
    );
    const vi = sheet.getByLabel("Tên tiếng Việt");
    const en = sheet.getByLabel("Tên tiếng Anh");
    assert.equal(await vi.inputValue(), destination.nameVi);
    assert.equal(await en.inputValue(), destination.nameEn);
    assert.equal(await sheet.getByText("Ảnh đại diện").count(), 0);
    await en.fill("West Lake, Hanoi");
    await button("Hủy").click();
    await button("Tiếp tục chỉnh sửa").click();
    assert.equal(await en.inputValue(), "West Lake, Hanoi");
    await button("Hủy").click();
    await button("Bỏ thay đổi").click();
    await sheet.getByText(destination.nameEn).waitFor();
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });

    await page.setViewportSize({ width: 390, height: 844 });
    await button("Thêm điểm đến").click();
    await vi.fill("Hội An");
    assert.equal(await sheet.evaluate((node) => node.offsetWidth), 390);
    await page.keyboard.press("Escape");
    await button("Bỏ thay đổi").click();
    await sheet.waitFor({ state: "hidden" });
  },
);
