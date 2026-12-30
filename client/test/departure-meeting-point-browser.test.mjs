import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { listen, startNext } from "./support/dashboard-browser.mjs";

const playwrightModule = process.env.PLAYWRIGHT_MODULE;

test(
  "departure editors search across regions and keep their draft when adding a meeting point",
  { skip: !playwrightModule },
  async (t) => {
    const departure = {
      id: "30e6c349-181f-4eb3-9652-031d5c11880b",
      tourId: "df7bce9c-a231-4b3c-8f9a-53269987c225",
      code: "D1",
      tourTitle: "Đà Lạt",
      departureDate: "2030-01-12",
      capacity: 16,
      confirmedSeats: 0,
      completePassengers: 0,
      missingPassengers: 0,
      operationStatus: "preparing",
      operationRevision: 1,
      canStartGathering: false,
      meetingRevision: 0,
    };
    const point = {
      id: "7a6da105-a420-4487-92bf-5dc72afddcd0",
      nameVi: "Cổng Bắc",
      nameEn: "North Gate",
      address: "12 Nguyễn Huệ, TP.HCM",
      mapsUrl: "https://maps.app.goo.gl/abcdef",
      directionsVi: "Cạnh nhà sách",
      directionsEn: "Next to the bookstore",
    };
    const options = [point];
    let actions = [];
    let reapplied = false;
    const bff = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://127.0.0.1");
      let data = { items: [] };

      if (pathname === "/user/me") {
        data = {
          permissions: [
            "UI:dashboard",
            "UI:dashboard/departure-operations",
            "departure_operation.get_all",
            "departure_operation.get_detail",
            "departure_operation.update",
            ...actions,
          ],
          user: {
            userId: "staff-a",
            email: "staff@example.test",
            fullName: "Staff A",
            roles: [{ id: "staff", name: "staff" }],
          },
        };
      } else if (pathname === "/departure-operations") {
        data = { items: [departure], total: 1 };
      } else if (pathname === "/departure-operations/" + departure.id) {
        data = departure;
      } else if (
        pathname === "/departure-operations/" + departure.id + "/meeting" &&
        request.method === "PUT"
      ) {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        const { meetingPointId, reapplyMeetingPoint, ...meeting } =
          JSON.parse(body);

        reapplied = reapplyMeetingPoint;

        departure.meeting = meeting;
        departure.meetingPointSource = options.find(
          (entry) => entry.id === meetingPointId,
        );
        departure.meetingPointCurrent = {
          ...departure.meetingPointSource,
          active: true,
        };
        departure.meetingRevision++;
        data = departure;
      } else if (pathname === "/meeting-points/options") {
        data = { items: options };
      } else if (pathname === "/meeting-points" && request.method === "POST") {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        data = {
          ...JSON.parse(body),
          id: "622e145f-0166-4fdd-8a39-c02d429d6ede",
        };
        options.push(data);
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
    const url =
      origin +
      "/vi/dashboard/departure-operations?record=" +
      departure.id +
      "&mode=edit";
    const button = (name) => page.getByRole("button", { name, exact: true });
    const add = button("Thêm điểm tập trung");
    const address = page.getByLabel("Địa chỉ");
    const notes = page.getByLabel("Lưu ý");

    await context.request.get(origin + "/api/backend/meeting-points/options", {
      timeout: 120000,
    });
    await page.goto(url, { timeout: 120000, waitUntil: "domcontentloaded" });
    await notes.waitFor({ timeout: 90000 });
    page.setDefaultTimeout(8000);
    assert.equal(await add.count(), 0);
    await page.getByText("Nhập riêng", { exact: true }).click();
    await page
      .getByPlaceholder("Tìm theo tên hoặc địa chỉ…")
      .fill("nguyen hue");
    await page.getByRole("option", { name: /Cổng Bắc/ }).click();
    assert.equal(await address.inputValue(), point.address);
    assert.equal(
      await page.getByLabel("Hướng dẫn tiếng Anh").inputValue(),
      point.directionsEn,
    );
    await address.fill("Cổng A");
    await page.getByText("Đã tùy chỉnh").waitFor();
    await page.getByLabel("Giờ (Việt Nam)").fill("16:00");
    await button("Lưu thay đổi").click();
    await page.getByText("Cổng A", { exact: true }).waitFor();
    await page.getByText("Đã tùy chỉnh").waitFor();
    await page.getByText(point.nameEn, { exact: true }).waitFor();
    await page.getByText(point.directionsVi, { exact: true }).waitFor();
    await page.getByText(point.directionsEn, { exact: true }).waitFor();

    const revised = {
      ...point,
      address: "Cổng B",
      directionsEn: "East entrance",
    };
    departure.meetingPointCurrent = { ...revised, active: false };
    await page.goto(url, { timeout: 120000, waitUntil: "domcontentloaded" });
    await page.getByText("Đã ngừng sử dụng").waitFor();
    assert.equal(await button("Áp dụng lại từ danh mục").count(), 0);

    departure.meetingPointCurrent.active = true;
    options[0] = revised;
    await page.reload({ timeout: 120000, waitUntil: "domcontentloaded" });
    await page.getByText("Đã tùy chỉnh").waitFor();
    await page.getByText("Danh mục đã cập nhật").waitFor();
    await notes.fill("Đoàn số 1");
    const compare = button("So sánh với danh mục");

    await compare.click();
    const comparison = page.getByRole("dialog", {
      name: "So sánh với danh mục",
    });

    await comparison.getByText("Cổng A", { exact: true }).waitFor();
    await comparison.getByText("Cổng B", { exact: true }).waitFor();
    await comparison.getByRole("button", { name: "Hủy", exact: true }).click();
    assert.equal(await address.inputValue(), "Cổng A");
    assert.equal(departure.meetingRevision, 1);
    await compare.click();
    await button("Áp dụng lại từ danh mục").click();
    assert.equal(await address.inputValue(), "Cổng B");
    assert.equal(await notes.inputValue(), "Đoàn số 1");
    assert.equal(await page.getByLabel("Giờ (Việt Nam)").inputValue(), "16:00");
    assert.equal(departure.meetingRevision, 1);
    await button("Lưu thay đổi").click();
    await page.getByText("Cổng B", { exact: true }).waitFor();
    assert.equal(reapplied, true);
    assert.equal(departure.meetingRevision, 2);

    actions = [
      "UI:dashboard/catalogs",
      "meeting_point.get_all",
      "meeting_point.create",
    ];
    await page.goto(url, { timeout: 120000, waitUntil: "domcontentloaded" });
    await notes.fill("Đoàn số 2");
    await page.getByLabel("Giờ (Việt Nam)").fill("17:30");
    await add.click();

    const sheet = page
      .getByRole("dialog")
      .filter({ hasText: "Thêm điểm tập trung" })
      .last();

    await sheet.getByLabel("Tên tiếng Việt").fill("Bến xe");
    await sheet.getByLabel("Địa chỉ").fill("1 Lê Lợi");
    await sheet.getByLabel("Hướng dẫn tiếng Việt").fill("Tầng trệt");
    await sheet.getByRole("button", { name: "Thêm điểm tập trung" }).click();
    await page.getByText(/Bến xe.*1 Lê Lợi/).waitFor();
    assert.equal(await notes.inputValue(), "Đoàn số 2");
    assert.equal(await page.getByLabel("Giờ (Việt Nam)").inputValue(), "17:30");
    assert.equal(await address.inputValue(), "1 Lê Lợi");
  },
);
