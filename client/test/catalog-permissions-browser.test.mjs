import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";

import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "staff see separate administration rows and navigate only to readable catalogs",
  { skip: !playwrightModule },
  async (t) => {
    const access = "UI:dashboard/catalogs";
    const destination = "destination.get_all";
    const meeting = "meeting_point.get_all";
    const age = "age_policy.get_all";
    let permissions = ["UI:dashboard/permissions", "role.get_all"];
    let requests = 0;
    const bff = createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = null;

      if (pathname === "/user/me") {
        data = {
          permissions,
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (pathname === "/role") {
        data = [
          {
            id: "000000000000000000000001",
            name: "editor",
            description: "",
            permissions: [access, destination, meeting, "meeting_point.update"],
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        ];
      } else if (pathname === "/role/permissions") {
        data = [
          access,
          "UI:dashboard/users",
          ...["destination", "meeting_point", "age_policy"].flatMap((type) =>
            ["get_all", "create", "update", "delete"].map(
              (action) => type + "." + action,
            ),
          ),
        ];
      } else if (pathname === "/destinations") {
        requests++;
        data = { items: [] };
      } else if (
        pathname === "/meeting-points" ||
        pathname === "/age-policies" ||
        pathname === "/public/tours"
      ) {
        data = { items: [] };
      } else if (pathname.startsWith("/public/website-content")) {
        response.writeHead(404, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ statusCode: 404, message: "Not found" }));

        return;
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
    const menu = page.getByRole("button", { name: "Quản lý danh mục" });
    const destinationLabel = "Điểm đến";
    const meetingLabel = "Điểm tập trung";
    const ageLabel = "Chính sách độ tuổi";

    const catalog = await context.request.get(
      origin + "/api/backend/role/permissions",
      { timeout: 120_000 },
    );

    assert.equal(catalog.status(), 200);
    await page.goto(origin + "/vi/dashboard/permissions", { timeout: 120_000 });
    await page.getByRole("table").waitFor({ timeout: 90_000 });
    assert.equal(await menu.count(), 0);
    assert.deepEqual(await page.locator("tbody th").allTextContents(), [
      "Quản trị",
      destinationLabel,
      meetingLabel,
      ageLabel,
      "Tài khoản nội bộ",
    ]);

    for (const name of [destinationLabel, meetingLabel, ageLabel]) {
      const row = page
        .getByRole("row")
        .filter({ has: page.getByRole("rowheader", { name, exact: true }) });

      assert.equal(await row.getByRole("checkbox").count(), 4, name);
      assert.equal(
        await row.getByRole("checkbox", { name: /Sửa$/ }).isChecked(),
        name === meetingLabel,
      );
    }

    const links = page.locator('a[href^="/vi/dashboard/catalogs/"]');
    const heading = (name) =>
      page.getByRole("heading", { level: 1, name, exact: true });

    async function open(codes, names) {
      permissions = [access, ...codes];

      await page.goto(url, { timeout: 120_000, waitUntil: "domcontentloaded" });
      await heading(names[0]).waitFor({ timeout: 90_000 });
      await links.first().waitFor();
      assert.deepEqual(await links.allTextContents(), names);
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      assert.equal(await links.first().getAttribute("aria-current"), "page");
      assert.equal(await page.getByRole("tablist").count(), 0);
    }

    await open([meeting], [meetingLabel]);
    await page.goto(url + "/destinations", { timeout: 120_000 });
    await page.waitForURL(url + "/meeting-points");
    await open([age], [ageLabel]);
    await open([age, meeting], [meetingLabel, ageLabel]);
    await page.getByText("Chưa có điểm tập trung.").waitFor();
    await menu.click();
    await links.first().waitFor({ state: "hidden" });
    await menu.click();
    await page.getByRole("link", { name: ageLabel }).click();
    await page.waitForURL(url + "/age-policies");
    await heading(ageLabel).waitFor();
    await page.getByText("Chưa có chính sách độ tuổi.").waitFor();
    assert.equal(await links.last().getAttribute("aria-current"), "page");
    assert.equal(requests, 0);

    const toggle = page.getByRole("button", { name: "Đóng hoặc mở thanh bên" });
    await toggle.click();
    await menu.click();
    await page.getByRole("menuitem", { name: meetingLabel }).waitFor();
    assert.equal(await page.getByRole("menuitem").count(), 2);
    await page.keyboard.press("Escape");
    await toggle.click();
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog");
    await search.getByRole("combobox").fill("diem tap trung");
    await search.getByText(meetingLabel, { exact: true }).click();
    await page.waitForURL(url + "/meeting-points");
    await heading(meetingLabel).waitFor();

    await open(
      [age, meeting, destination],
      [destinationLabel, meetingLabel, ageLabel],
    );
    await page.getByText("Chưa có điểm đến.").waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Thêm điểm đến" }).count(),
      0,
    );

    permissions = ["UI:dashboard/tours", "tour.get_all", "tour.update"];
    await page.goto(url, { timeout: 120_000 });
    await page.waitForURL(origin + "/vi", { timeout: 120_000 });
    assert.equal(await menu.count(), 0);
  },
);
