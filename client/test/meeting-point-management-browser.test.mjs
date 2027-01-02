import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff search meeting points and manage bilingual details within their permissions",
  { skip: !playwrightModule },
  async (t) => {
    const point = {
      id: "7a6da105-a420-4487-92bf-5dc72afddcd0",
      nameVi: "Cổng Bắc",
      nameEn: "North gate",
      address: "12 Nguyễn Huệ",
      mapsUrl: "https://maps.app.goo.gl/abcdef",
      directionsVi: "Cạnh nhà sách",
      directionsEn: "Next to the bookstore",
      active: true,
      usageCount: 1,
    };
    const other = {
      ...point,
      id: "622e145f-0166-4fdd-8a39-c02d429d6ede",
      nameVi: "Bến xe",
      nameEn: "",
      address: "53 Lê Lợi",
      active: false,
      usageCount: 0,
    };
    const departureId = "30e6c349-181f-4eb3-9652-031d5c11880b";
    let actions = [];
    const removed = [];
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/catalogs",
            "meeting_point.get_all",
            ...actions,
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (pathname === "/meeting-points") {
        data = {
          items: [point, other].filter((item) => !removed.includes(item.id)),
        };
      } else if (request.method === "DELETE") {
        const id = pathname.split("/").at(-1);

        if (id === point.id) {
          response.writeHead(409, { "Content-Type": "application/json" });
          response.end(
            JSON.stringify({
              statusCode: 409,
              message: "MEETING_POINT_IN_USE",
            }),
          );

          return;
        }

        removed.push(id);
        data = { id };
      } else if (pathname === "/meeting-points/" + point.id + "/usage") {
        data = {
          total: 1,
          items: actions.includes("departure_operation.get_detail")
            ? [
                {
                  id: departureId,
                  code: "KH-122",
                  title: "Đà Lạt",
                  departureDate: "2030-01-12",
                },
              ]
            : [],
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
      { name: "session_access", value: "test.staff-a.token", url: origin },
    ]);
    const page = await context.newPage();
    const url = origin + "/vi/dashboard/catalogs";
    const button = (name) => page.getByRole("button", { name, exact: true });

    const sheet = page
      .getByRole("dialog")
      .and(
        page.locator(
          '[data-slot="sheet-content"], [data-slot="dialog-content"]',
        ),
      );
    const open = button(point.nameVi);
    const add = button("Thêm điểm tập trung");

    await context.request.get(origin + "/api/backend/meeting-points", {
      timeout: 120_000,
    });
    await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
    await page
      .getByRole("heading", { name: "Điểm tập trung", level: 1 })
      .waitFor({ timeout: 90000 });
    await open.waitFor({ timeout: 90000 });
    const emptyTranslation = page
      .getByRole("row")
      .filter({ hasText: other.nameVi })
      .getByRole("cell")
      .nth(2);
    assert.equal(await emptyTranslation.textContent(), "");
    page.setDefaultTimeout(7000);
    assert.equal(await add.count(), 0);
    const usage = button("Đang sử dụng Cổng Bắc (1)");

    await usage.click();
    await sheet
      .getByText("Bạn không có quyền xem chi tiết nơi sử dụng.")
      .waitFor();
    assert.equal(await sheet.getByRole("link").count(), 0);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });

    const search = page.getByPlaceholder("Tìm theo tên hoặc địa chỉ…");

    await search.fill("nguyen hue");
    await button(other.nameVi).waitFor({ state: "hidden" });
    await search.fill("Bến");
    await button(other.nameVi).waitFor();
    await open.waitFor({ state: "hidden" });
    await search.clear();
    await open.click();
    await sheet.getByText(point.directionsEn).waitFor();
    assert.equal(await button("Chỉnh sửa").count(), 0);
    assert.equal(await button("Xóa điểm tập trung").count(), 0);
    await page.keyboard.press("Escape");

    actions = [
      "meeting_point.update",
      "UI:dashboard/departure-operations",
      "departure_operation.get_all",
      "departure_operation.get_detail",
    ];
    await page.reload();
    await usage.click();
    const link = sheet.getByRole("link", { name: /KH-122.*Đà Lạt/ });

    assert.equal(
      await link.getAttribute("href"),
      "/vi/dashboard/departure-operations?record=" + departureId,
    );
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
    await open.click();
    await button("Chỉnh sửa").click();
    const vi = sheet.getByLabel("Hướng dẫn tiếng Việt");
    const en = sheet.getByLabel("Hướng dẫn tiếng Anh");
    assert.equal(await vi.inputValue(), point.directionsVi);
    assert.equal(await en.inputValue(), point.directionsEn);
    assert.equal(await sheet.getByLabel("Địa chỉ").inputValue(), point.address);
    assert.equal(
      await sheet.getByLabel("Liên kết Google Maps").inputValue(),
      point.mapsUrl,
    );
    assert.equal(
      await sheet.evaluate(
        (node) =>
          node.offsetLeft > 0 &&
          node.offsetLeft + node.offsetWidth === window.innerWidth,
      ),
      true,
    );
    const prompts = [];
    page.on("dialog", async (dialog) => {
      prompts.push(dialog.message());
      await dialog.accept();
    });

    await en.fill("Park entrance");
    await button("Hủy").click();
    await button("Bỏ thay đổi").click();
    await sheet.getByText(point.directionsEn).waitFor();
    assert.deepEqual(prompts, []);
    await button("Chỉnh sửa").click();
    assert.equal(await en.inputValue(), point.directionsEn);
    await en.fill("Park entrance");
    await page.keyboard.press("Escape");
    await button("Bỏ thay đổi").click();
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(prompts, []);

    actions = ["meeting_point.create", "meeting_point.delete"];
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await open.click();
    const deletePoint = button("Xóa điểm tập trung");
    const confirmation = page.getByRole("dialog", {
      name: "Xóa điểm tập trung",
      exact: true,
    });

    await deletePoint.click();
    await confirmation.getByRole("button", { name: "Hủy" }).click();
    await sheet.getByText(point.directionsEn).waitFor();
    assert.deepEqual(removed, []);

    await deletePoint.click();
    await confirmation
      .getByRole("button", { name: "Xóa điểm tập trung" })
      .click();
    await page
      .getByText(
        "Điểm tập trung đang được sử dụng trong chuyến đi nên không thể xóa.",
      )
      .waitFor();
    await sheet.getByText(point.directionsEn).waitFor();
    assert.equal(await button("Chỉnh sửa").count(), 0);
    await page.keyboard.press("Escape");
    await add.click();
    const name = sheet.getByLabel("Tên tiếng Việt");
    await name.fill("Cổng phía Nam");
    assert.equal(await sheet.evaluate((node) => node.offsetWidth), 390);
    await button("Đóng").click();
    await button("Bỏ thay đổi").click();
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(prompts, []);

    await page.getByRole("checkbox", { name: "Chọn tất cả" }).click();
    const toolbar = page.getByRole("toolbar", { name: /Thao tác hàng loạt/ });

    assert.deepEqual(
      await toolbar
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute("aria-label")),
        ),
      ["Bỏ chọn", "Xóa các mục đã chọn", "Xuất các dòng đã chọn ra CSV"],
    );
    await button("Xóa các mục đã chọn").click();
    await sheet.getByRole("button", { name: "Xóa" }).click();
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(removed, [other.id]);
    await open.waitFor();
    assert.equal(await button(other.nameVi).count(), 0);
  },
);
