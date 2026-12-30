import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff confirm default changes and duplicate ages and confirm discarding unsaved edits",
  { skip: !playwrightModule },
  async (t) => {
    const policy = {
      id: "7a6da105-a420-4487-92bf-5dc72afddcd0",
      name: "Gia đình",
      childMinAge: 3,
      adultMinAge: 12,
      active: true,
      isDefault: false,
      usageCount: 1,
    };
    const standard = {
      id: "50a38e38-7225-4ace-9651-ec95c7934e5c",
      name: "Tiêu chuẩn",
      childMinAge: 2,
      adultMinAge: 12,
      active: true,
      isDefault: true,
      usageCount: 0,
    };
    const inactive = {
      ...policy,
      id: "1e38d9ca-c205-447b-98ba-bde8df3e521e",
      name: "Mùa hè",
      active: false,
    };
    const items = [policy, standard, inactive];
    const statusWrites = [];
    const linked = {
      id: "fb65cd7c-c108-4682-8d58-2df159bf33ce",
      title: "Hành trình biển",
      locale: "vi",
    };
    let canEdit = false;
    const bff = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/catalogs",
            "age_policy.get_all",
            ...(canEdit
              ? [
                  "age_policy.create",
                  "age_policy.update",
                  "UI:dashboard/tours",
                  "tour.get_all",
                ]
              : []),
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (
        pathname === `/age-policies/${policy.id}` &&
        request.method === "PUT"
      ) {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        const values = JSON.parse(body);

        statusWrites.push(values);
        policy.active = values.active;
        data = policy;
      } else if (pathname === "/age-policies" && request.method === "POST") {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        const values = JSON.parse(body);

        if (!values.confirmDuplicateAges) {
          response.writeHead(409, { "Content-Type": "application/json" });
          response.end(
            JSON.stringify({
              statusCode: 409,
              message: "AGE_POLICY_DUPLICATE_AGES",
            }),
          );

          return;
        }

        data = {
          ...values,
          id: "b597aca8-f148-49c6-a0bb-36944720546e",
          isDefault: false,
          usageCount: 0,
        };
        items.push(data);
      } else if (
        pathname === `/age-policies/${policy.id}/default` &&
        request.method === "PUT"
      ) {
        policy.isDefault = true;
        standard.isDefault = false;
        data = policy;
      } else if (pathname === `/age-policies/${policy.id}/usage`) {
        data = { total: 1, items: canEdit ? [linked] : [] };
      } else if (pathname === "/age-policies") {
        data = { items };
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

    await context.request.get(origin + "/api/backend/age-policies", {
      timeout: 120_000,
    });
    await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
    await button(policy.name).waitFor({ timeout: 90_000 });
    page.setDefaultTimeout(7000);
    const sheet = page
      .getByRole("dialog")
      .and(
        page.locator(
          '[data-slot="sheet-content"], [data-slot="dialog-content"]',
        ),
      );
    const defaultRow = page.getByRole("row").filter({
      has: page.getByRole("checkbox", { name: /làm mặc định/, checked: true }),
    });
    const defaultFor = (name) =>
      page.getByRole("checkbox", {
        name: `Đặt ${name} làm mặc định`,
      });
    const chooseDefault = defaultFor(policy.name);

    await defaultRow.getByText(standard.name).waitFor();
    assert.equal(await chooseDefault.isDisabled(), true);
    assert.deepEqual(
      (await page.locator("thead th").allTextContents()).slice(4, 7),
      ["Mặc định", "Đang sử dụng", "Trạng thái"],
    );

    const selectAll = page.getByRole("checkbox", { name: "Chọn tất cả" });
    const toolbar = page.getByRole("toolbar", { name: /Thao tác hàng loạt/ });
    const updateStatus = toolbar.getByRole("button", {
      name: "Cập nhật trạng thái",
    });
    const deactivate = page.getByRole("menuitem", {
      name: "Ngừng sử dụng",
    });
    await selectAll.click();
    await toolbar.waitFor();
    assert.equal(await updateStatus.count(), 0);
    assert.match(await toolbar.textContent(), /chính sách độ tuổi/);
    const search = page.getByPlaceholder("Tìm theo tên chính sách…");

    await search.fill(policy.name);
    await page
      .getByRole("toolbar", { name: /Thao tác hàng loạt cho 1 mục/ })
      .waitFor();
    const download = page.waitForEvent("download");

    await button("Xuất các dòng đã chọn ra CSV").click();
    const file = await download;
    const csv = await readFile(await file.path(), "utf8");

    assert.equal(file.suggestedFilename(), "age-policies.csv");
    assert.ok(csv.includes(policy.name));
    assert.ok(!csv.includes(standard.name));
    assert.ok(!csv.includes(inactive.name));
    await toolbar.waitFor({ state: "hidden" });
    await search.clear();

    const usage = button("Đang sử dụng Gia đình (1)");

    await usage.click();
    await sheet
      .getByText("Bạn không có quyền xem chi tiết nơi sử dụng.")
      .waitFor();
    assert.equal(await sheet.getByRole("link").count(), 0);
    await button("Đóng").last().click();

    canEdit = true;
    await page.reload();
    await usage.click();
    assert.equal(
      await sheet
        .getByRole("link", { name: linked.title })
        .getAttribute("href"),
      `/vi/dashboard/tours/${linked.id}?mode=view&language=vi`,
    );
    await button("Đóng").last().click();
    assert.equal(await defaultFor(standard.name).isDisabled(), true);
    assert.equal(await defaultFor(inactive.name).isDisabled(), true);
    await selectAll.click();
    await updateStatus.click();
    await page.getByRole("menuitem", { name: "Kích hoạt" }).waitFor();
    await deactivate.click();
    await sheet.getByText(/Có chính sách trùng mốc tuổi/).waitFor();
    await button("Hủy").click();
    assert.equal(statusWrites.length, 0);
    await updateStatus.click();
    await deactivate.click();
    await sheet.getByRole("button", { name: "Ngừng sử dụng" }).click();
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(
      statusWrites.map(({ active }) => active),
      [false],
    );
    assert.equal(statusWrites[0].confirmDuplicateAges, true);
    assert.equal(await chooseDefault.isDisabled(), true);
    assert.equal(await defaultFor(standard.name).isChecked(), true);
    await page.reload();
    await page.getByRole("checkbox", { name: "Chọn dòng · Gia đình" }).click();
    await updateStatus.click();
    await page.getByRole("menuitem", { name: "Kích hoạt" }).click();
    await sheet.getByRole("button", { name: "Kích hoạt" }).click();
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(
      statusWrites.map(({ active }) => active),
      [false, true],
    );
    await chooseDefault.click();
    await sheet.getByText(/Gia đình.*chọn sẵn.*hành trình mới/).waitFor();
    await button("Hủy").click();
    await page.reload();
    await defaultRow.getByText(standard.name).waitFor();

    await chooseDefault.click();
    await button("Đặt làm mặc định").click();
    await defaultRow.getByText(policy.name).waitFor();
    await page.reload();
    await defaultRow.getByText(policy.name).waitFor();
    assert.equal(await defaultRow.count(), 1);

    await button(policy.name).click();
    await button("Chỉnh sửa").click();
    assert.equal(
      await sheet.evaluate(
        (node) =>
          node.offsetLeft + node.offsetWidth === window.innerWidth &&
          node.offsetLeft > 0,
      ),
      true,
    );
    assert.equal(await sheet.getByRole("switch").isDisabled(), true);
    const name = sheet.getByLabel("Tên chính sách");

    assert.equal(await name.inputValue(), policy.name);
    await name.fill("Gia đình nhỏ");
    await button("Hủy").click();
    await button("Bỏ thay đổi").click();
    await button("Chỉnh sửa").waitFor();
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });

    await page.setViewportSize({ width: 390, height: 844 });
    await button("Thêm chính sách").click();
    await name.fill("Dã ngoại");
    assert.equal(await sheet.evaluate((node) => node.offsetWidth), 390);
    assert.equal(await sheet.getByRole("spinbutton").count(), 0);
    assert.equal(await sheet.locator('input[inputmode="numeric"]').count(), 2);

    await sheet.getByLabel("Tuổi tối thiểu của trẻ em").fill("3");
    await sheet.getByLabel("Tuổi tối thiểu của người lớn").fill("12");
    await sheet.getByRole("button", { name: "Thêm chính sách" }).click();
    await button("Tiếp tục lưu").click();
    await sheet.waitFor({ state: "hidden" });
    await button("Dã ngoại").waitFor();
  },
);
