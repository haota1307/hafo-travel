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
    const tour = {
      id: "b597aca8-f148-49c6-a0bb-36944720546e",
      slug: "hue",
      title: "Khám phá Huế",
      locationLabel: "Huế, Việt Nam",
      durationDays: 2,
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
    let canEdit = true;
    const bff = createServer(async (request, response) => {
      const url = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (url.pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/tours",
            "tour.get_all",
            ...(canEdit ? ["tour.update", "tour.create"] : []),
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
          version: state.version,
          page: {
            description: "Original description",
            guests: "",
            dates: "",
            durationDays: 2,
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

    await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
    await actions.waitFor({ timeout: 90_000 });
    page.setDefaultTimeout(7000);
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
    assert.deepEqual(
      body.page.destinationIds,
      destinations.map(({ id }) => id),
    );
    assert.deepEqual(body.page.cardTitle, ["Custom card"]);
    assert.equal(body.page.description, "Original description");
    assert.equal(body.page.layout.blocks[0].title, "Intro");

    await openEdit();
    await title.fill("Đang biên soạn");
    page.once("dialog", (dialog) => dialog.dismiss());
    await button("EN").click();
    assert.equal(await title.inputValue(), "Đang biên soạn");
    tour.locales[0].version++;
    pages.vi.title = "Bản mới hơn";
    await button("Lưu thay đổi").click();
    const reload = button("Tải phiên bản mới nhất");
    await reload.waitFor();
    assert.equal(await title.inputValue(), "Đang biên soạn");
    assert.equal(await button("Lưu thay đổi").isDisabled(), true);
    page.once("dialog", (dialog) => dialog.accept());
    await reload.click();
    await reload.waitFor({ state: "hidden" });
    assert.equal(await title.inputValue(), "Bản mới hơn");
    await button("Hủy").click();
    assert.equal(writes.length, 1);

    canEdit = false;
    await page.reload({ waitUntil: "domcontentloaded" });
    await actions.click();
    await page.getByRole("menuitem", { name: "Xem chi tiết" }).waitFor();
    assert.equal(await page.getByRole("menuitem").count(), 1);
  },
);
