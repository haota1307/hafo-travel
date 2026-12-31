import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { json } from "node:stream/consumers";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff edit a localized tour draft from the list without replacing page content or publishing",
  { skip: !playwrightModule },
  async (t) => {
    const destinations = [
      {
        id: "7a6da105-a420-4487-92bf-5dc72afddcd0",
        nameVi: "Huế",
        nameEn: "Hue",
        active: true,
      },
      {
        id: "b069747f-b963-4025-9923-2a7cb74c71f6",
        nameVi: "Hội An",
        nameEn: "Hoi An",
        active: true,
      },
    ];
    const policies = [
      {
        id: "2284285a-f719-4728-b2a9-adf37837ef79",
        name: "Gia đình",
        childMinAge: 3,
        adultMinAge: 13,
        active: true,
        isDefault: true,
      },
    ];
    const tour = {
      id: "b597aca8-f148-49c6-a0bb-36944720546e",
      slug: "hue",
      title: "Khám phá Huế",
      locationLabel: "Huế, Việt Nam",
      durationDays: 2,
      durationNights: 1,
      locales: ["vi", "en"].map((locale) => ({
        locale,
        version: locale === "vi" ? 5 : 3,
        publishedAt: "2026-01-01T00:00:00Z",
        hasUnpublishedChanges: false,
      })),
    };
    const pages = {
      vi: { title: tour.title, locationLabel: tour.locationLabel },
      en: { title: "Discover Hue", locationLabel: "Hue" },
    };
    const writes = [];
    const ageWrites = [];
    const currentAgePolicy = policies[0];
    let agePolicySource = {
      ...currentAgePolicy,
      childMinAge: 2,
      adultMinAge: 12,
    };
    let guestAgeRules = { childMinAge: 4, adultMinAge: 14 };
    let canPublish = false;
    let canEdit = true;
    let canCreateDestination = true;
    const bff = createServer(async (request, response) => {
      const url = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (url.pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/tours",
            "tour.get_all",
            ...(canCreateDestination
              ? [
                  "UI:dashboard/catalogs",
                  "destination.get_all",
                  "age_policy.get_all",
                  "age_policy.create",
                  "destination.create",
                ]
              : []),
            ...(canEdit ? ["tour.update", "tour.create"] : []),
            ...(canPublish ? ["tour.publish"] : []),
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (url.pathname === "/tours") {
        data = { items: [tour], total: 1 };
      } else if (
        url.pathname === "/destinations" &&
        request.method === "POST"
      ) {
        data = {
          ...(await json(request)),
          id: "bb05a88d-4957-45eb-bda1-b6f5b2518fb2",
          usageCount: 0,
        };
        destinations.push(data);
      } else if (
        url.pathname === "/age-policies" &&
        request.method === "POST"
      ) {
        data = {
          ...(await json(request)),
          id: "06d6868c-b083-44bd-8e39-4f92e90ee031",
          isDefault: false,
        };
        policies.push(data);
      } else if (url.pathname === "/tours/age-policies") {
        data = { items: policies.filter(({ active }) => active) };
      } else if (url.pathname === "/public/tours") {
        data = { items: [] };
      } else if (url.pathname === `/tours/${tour.id}/guest-age-rules`) {
        const values = await json(request);

        ageWrites.push(values);
        guestAgeRules = values.guestAgeRules;

        if (values.agePolicyId) {
          agePolicySource = { ...currentAgePolicy };
        }

        data = { guestAgeRules, agePolicySource };
      } else if (url.pathname === "/tours/destinations") {
        data = { items: destinations };
      } else if (url.pathname.startsWith("/tours/")) {
        const locale =
          url.searchParams.get("locale") ?? url.pathname.split("/").at(-1);
        const state = tour.locales.find((item) => item.locale === locale);

        if (request.method !== "GET") {
          const body = await json(request);

          if (body.version !== state.version) {
            response.writeHead(409, { "Content-Type": "application/json" });
            response.end(
              JSON.stringify({ statusCode: 409, message: "TOUR_PAGE_CHANGED" }),
            );

            return;
          }

          writes.push({ method: request.method, path: url.pathname, body });
          pages[locale] = body.page;
          state.hasUnpublishedChanges = true;
          state.version++;
        }

        data = {
          tour,
          locale,
          agePolicySource,
          guestAgeRules,
          currentAgePolicy,
          version: state.version,
          page: {
            description: "Original description",
            guests: "",
            dates: "",
            durationDays: 2,
            durationNights: 1,
            destinationIds: [destinations[0].id],
            cardTitle: ["Custom card"],
            layout: {
              hero: "wide",
              blocks: [{ id: "about", kind: "about", title: "Intro" }],
            },
            ...pages[locale],
          },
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
    const url = origin + "/vi/dashboard/tours";
    const button = (name) => page.getByRole("button", { name, exact: true });
    const actions = button("Thao tác với Khám phá Huế");
    const openEdit = async () => {
      await actions.click();
      await page.getByRole("menuitem", { name: "Biên tập nội dung" }).waitFor();
      await page.getByRole("menuitem", { name: "Chỉnh sửa thông tin" }).click();
    };

    const options = await context.request.get(
      origin + "/api/backend/tours/destinations",
      { timeout: 240_000 },
    );

    assert.equal(options.status(), 200);
    await page.goto(url, { timeout: 240_000, waitUntil: "domcontentloaded" });
    await actions.waitFor({ timeout: 90_000 });
    page.setDefaultTimeout(7000);
    await page.getByText("2 ngày 1 đêm", { exact: true }).waitFor();
    const add = "Thêm điểm đến";
    const destination = page.getByRole("dialog", { name: add });
    const create = page.getByRole("dialog", { name: "Thêm hành trình" });

    await button("Thêm hành trình").click();
    await create.getByLabel("Tên hành trình").fill("Hành trình mới");
    const adult = "Tuổi tối thiểu của người lớn";
    const child = "Tuổi tối thiểu của trẻ em";
    const addPolicy = "Thêm chính sách";
    const policySheet = page.getByRole("dialog", { name: addPolicy });
    const policyPicker = create.getByRole("combobox", {
      name: "Chính sách độ tuổi",
    });
    const policySearch = page.getByPlaceholder("Tìm theo tên chính sách…");
    const suggestPolicy = page.getByRole("option", {
      name: /Bạn có muốn thêm.*Hè/,
    });
    const destinationPicker = (scope) =>
      scope.getByRole("combobox", { name: /Điểm đến/ });
    const search = page.getByPlaceholder("Tìm theo tên điểm đến…");
    const selectCustom = async (scope) => {
      await scope.getByRole("combobox", { name: "Chính sách độ tuổi" }).click();
      await page.getByRole("option", { name: "Thiết lập riêng" }).click();
    };

    await create.getByText("Gia đình", { exact: true }).waitFor();
    assert.equal(await create.getByText("Mốc tuổi theo nhóm khách").count(), 0);
    const childBox = await create.getByLabel(child).boundingBox();
    const adultBox = await create.getByLabel(adult).boundingBox();
    assert.equal(childBox.y, adultBox.y);
    assert.ok(childBox.x + childBox.width < adultBox.x);
    assert.equal(await create.getByLabel(child).isDisabled(), true);
    assert.equal(await create.getByLabel(adult).isDisabled(), true);
    assert.equal(await create.getByLabel(adult).inputValue(), "13");
    assert.equal(await button(addPolicy).count(), 0);
    assert.equal(await button("Dùng chính sách mặc định").count(), 0);
    await policyPicker.click();
    await policySearch.fill("gia dinh");
    await page.getByRole("option", { name: "Gia đình" }).waitFor();
    assert.equal(
      await page.getByRole("option", { name: /Bạn có muốn thêm/ }).count(),
      0,
    );
    await policySearch.fill("Hè");
    await suggestPolicy.click();
    assert.equal(
      await policySheet.getByLabel("Tên chính sách").inputValue(),
      "Hè",
    );
    await policySheet.getByRole("button", { name: "Đóng" }).click();
    await policySheet.waitFor({ state: "hidden" });
    assert.equal(await create.getByLabel(adult).inputValue(), "13");
    await policyPicker.click();
    await policySearch.fill("Hè");
    await policySearch.press("ArrowDown");
    await policySearch.press("Enter");
    assert.equal(
      await policySheet.getByLabel("Tên chính sách").inputValue(),
      "Hè",
    );
    await policySheet.getByLabel(child).fill("4");
    await policySheet.getByLabel(adult).fill("14");
    await policySheet.getByRole("button", { name: addPolicy }).click();
    await policySheet.waitFor({ state: "hidden" });
    await create.getByText("Hè", { exact: true }).waitFor();
    assert.equal(await create.getByLabel(child).inputValue(), "4");
    assert.equal(await create.getByLabel(adult).inputValue(), "14");
    assert.equal(await create.getByLabel(adult).isDisabled(), true);
    await selectCustom(create);
    await create.getByLabel(adult).fill("15");
    await policyPicker.click();
    await page.getByRole("option", { name: "Gia đình" }).click();
    await create.getByText("Gia đình", { exact: true }).waitFor();
    assert.equal(await create.getByLabel(adult).inputValue(), "13");
    assert.equal(
      await create.getByLabel("Tên hành trình").inputValue(),
      "Hành trình mới",
    );

    assert.equal(await create.getByRole("button", { name: add }).count(), 0);
    const height = (locator) =>
      locator.evaluate((node) => node.getBoundingClientRect().height);
    assert.equal(
      await height(destinationPicker(create)),
      await height(create.getByLabel("Tên hành trình")),
    );
    await destinationPicker(create).click();
    await search.fill("hoi an");
    await page.getByRole("option", { name: /Hội An/ }).waitFor();
    assert.equal(
      await page.getByRole("option", { name: /Bạn có muốn thêm/ }).count(),
      0,
    );
    await search.fill("Chưa lưu");
    await page
      .getByRole("option", { name: /Bạn có muốn thêm.*Chưa lưu/ })
      .click();
    assert.equal(
      await destination.getByLabel("Tên tiếng Việt").inputValue(),
      "Chưa lưu",
    );
    await destination.getByRole("button", { name: add }).click();
    await destination.getByText("Nhập tên điểm đến.").waitFor();
    await destination.getByRole("button", { name: "Đóng" }).click();
    await destination.waitFor({ state: "hidden" });
    assert.equal(
      await create.getByLabel("Tên hành trình").inputValue(),
      "Hành trình mới",
    );
    assert.equal(
      await create.getByLabel("Nhãn địa điểm hiển thị").inputValue(),
      "",
    );
    assert.equal(destinations.length, 2);
    await create.getByRole("button", { name: "Đóng" }).click();
    await button("Bỏ thay đổi").click();

    await openEdit();
    const sheet = page.getByRole("dialog", { name: "Chỉnh sửa thông tin" });
    const title = sheet.getByLabel("Tên hành trình");
    const label = sheet.getByLabel("Nhãn địa điểm hiển thị");
    assert.equal(await title.inputValue(), tour.title);
    await sheet.getByRole("combobox").click();
    await page.getByRole("option", { name: /Hội An/ }).click();
    assert.equal(await label.inputValue(), "Huế, Việt Nam");
    await title.click();
    await button("Hủy").click();
    await button("Bỏ thay đổi").click();
    await openEdit();
    await sheet.getByText("EN", { exact: true }).click();
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll("input")).some(
        (input) => input.value === "Discover Hue",
      ),
    );
    await title.fill("Central Vietnam");
    await sheet.getByRole("combobox").click();
    await page.getByRole("option", { name: /Hoi An/ }).click();
    assert.equal(await label.inputValue(), "Hue – Hoi An");
    await sheet.getByLabel("Số ngày").fill("4");
    assert.equal(await sheet.getByLabel("Số đêm").inputValue(), "1");
    await sheet.getByLabel("Số đêm").fill("0");
    await label.fill("Heritage trail");
    await destinationPicker(sheet).click();
    await search.fill("Đà Nẵng");
    await search.press("ArrowDown");
    await search.press("Enter");
    assert.equal(
      await destination.getByLabel("Tên tiếng Việt").inputValue(),
      "Đà Nẵng",
    );
    await destination.getByLabel("Tên tiếng Anh").fill("Da Nang");
    await destination.getByRole("button", { name: add }).click();
    await destination.waitFor({ state: "hidden" });
    await sheet.getByText("Đà Nẵng", { exact: true }).waitFor();
    assert.equal(await label.inputValue(), "Heritage trail");
    assert.equal(await title.inputValue(), "Central Vietnam");
    assert.equal(writes.length, 0);
    await button("Lưu thay đổi").click();
    await sheet.waitFor({ state: "hidden" });
    await page.getByText("Đã đăng · có bản nháp mới").waitFor();
    assert.equal(page.url(), url);
    assert.equal(writes.length, 1);
    const [{ method, path, body }] = writes;
    assert.equal(method, "PATCH");
    assert.equal(path, `/tours/${tour.id}/drafts/en`);
    assert.equal(body.version, 3);
    assert.equal(body.page.title, "Central Vietnam");
    assert.equal(body.page.durationDays, 4);
    assert.equal(body.page.durationNights, 0);
    assert.equal(body.page.locationLabel, "Heritage trail");
    assert.equal(destinations.length, 3);
    assert.deepEqual(
      body.page.destinationIds,
      destinations.map(({ id }) => id),
    );
    assert.deepEqual(body.page.cardTitle, ["Custom card"]);
    assert.equal(body.page.description, "Original description");
    assert.equal(body.page.layout.blocks[0].title, "Intro");

    await openEdit();
    await title.fill("Đang biên soạn");
    await button("EN").click();
    await button("Tiếp tục chỉnh sửa").click();
    assert.equal(await title.inputValue(), "Đang biên soạn");
    tour.locales[0].version++;
    pages.vi.title = "Bản mới hơn";
    await button("Lưu thay đổi").click();
    const reload = button("Tải phiên bản mới nhất");
    await reload.waitFor();
    assert.equal(await title.inputValue(), "Đang biên soạn");
    assert.equal(await button("Lưu thay đổi").isDisabled(), true);
    await reload.click();
    await button("Bỏ thay đổi").click();
    await reload.waitFor({ state: "hidden" });
    assert.equal(await title.inputValue(), "Bản mới hơn");
    await button("Hủy").click();
    assert.equal(writes.length, 1);

    canCreateDestination = false;
    await page.reload({ waitUntil: "domcontentloaded" });
    await openEdit();
    await button("EN").click();
    await sheet.getByText("Đà Nẵng", { exact: true }).waitFor();
    assert.equal(await label.inputValue(), "Heritage trail");
    assert.equal(await button(add).count(), 0);
    await destinationPicker(sheet).click();
    await search.fill("Vịnh mới");
    assert.equal(
      await page.getByRole("option", { name: /Bạn có muốn thêm/ }).count(),
      0,
    );
    await page.keyboard.press("Escape");
    await button("Hủy").click();
    await openEdit();
    await sheet.getByRole("combobox").click();
    await page.getByRole("option", { name: /Đà Nẵng/ }).click();
    await title.click();
    await sheet.getByText("Đà Nẵng", { exact: true }).waitFor();
    assert.equal(await label.inputValue(), "Huế, Việt Nam");
    await button("Hủy").click();
    await button("Bỏ thay đổi").click();

    await button("Thêm hành trình").click();
    await create.getByText("Gia đình", { exact: true }).waitFor();
    assert.equal(await button(addPolicy).count(), 0);
    await policyPicker.click();
    await policySearch.fill("Hè mới");
    await page.getByText("Không tìm thấy kết quả phù hợp.").waitFor();
    assert.equal(await suggestPolicy.count(), 0);
    await page.keyboard.press("Escape");
    await create.getByRole("button", { name: "Đóng" }).click();

    const openAgeRules = async () => {
      await page.goto(`${url}/${tour.id}`, {
        timeout: 120_000,
        waitUntil: "domcontentloaded",
      });
      await button("Tóm tắt và thẻ danh mục").click({ timeout: 90_000 });
      await button("Thuộc tính").click();
    };
    const compare = button("So sánh mốc tuổi");
    const reapply = button("Áp dụng lại từ danh mục");

    await openAgeRules();
    await page.getByText("Đã tùy chỉnh").waitFor();
    await page.getByText("Danh mục đã cập nhật").waitFor();
    await compare.click();
    assert.equal(await reapply.count(), 0);
    await page.keyboard.press("Escape");

    canPublish = true;
    await openAgeRules();
    await compare.click();
    const comparison = page.getByRole("dialog", { name: "So sánh mốc tuổi" });

    await comparison
      .getByText("Trẻ em từ 4 tuổi, người lớn từ 14 tuổi")
      .waitFor();
    await comparison
      .getByText("Trẻ em từ 3 tuổi, người lớn từ 13 tuổi")
      .waitFor();
    await comparison.getByRole("button", { name: "Hủy" }).click();
    assert.equal(await page.getByLabel(child).inputValue(), "4");
    assert.equal(await page.getByLabel(adult).inputValue(), "14");

    await compare.click();
    await reapply.click();
    assert.equal(await page.getByLabel(child).inputValue(), "3");
    assert.equal(await page.getByLabel(adult).inputValue(), "13");
    assert.equal(ageWrites.length, 0);
    await button("Lưu mốc tuổi").click();
    await page.getByText("Đã cập nhật mốc tuổi.").waitFor();
    assert.deepEqual(ageWrites, [
      {
        agePolicyId: currentAgePolicy.id,
        guestAgeRules: { childMinAge: 3, adultMinAge: 13 },
      },
    ]);

    currentAgePolicy.active = false;
    await openAgeRules();
    await page.getByText("Đã ngừng sử dụng").waitFor();
    assert.equal(await reapply.count(), 0);
    assert.equal(await page.getByLabel(adult).isDisabled(), true);
    await selectCustom(page);
    await page.getByLabel(adult).fill("17");
    await button("Lưu mốc tuổi").click();
    await page.getByText("Đã cập nhật mốc tuổi.").waitFor();
    assert.deepEqual(ageWrites[1], {
      agePolicyId: null,
      guestAgeRules: { childMinAge: 3, adultMinAge: 17 },
    });

    canEdit = false;
    canPublish = false;
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await actions.click();
    await page.getByRole("menuitem", { name: "Xem chi tiết" }).waitFor();
    assert.equal(await page.getByRole("menuitem").count(), 1);
  },
);
