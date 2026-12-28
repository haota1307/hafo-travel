import { register } from "node:module";

register("./support/bookings-loader.mjs", import.meta.url);

const { test } = await import("node:test");
const { default: assert } = await import("node:assert/strict");
const { QueryClient } = await import("@tanstack/react-query");
const { renderOverview } =
  await import("./support/dashboard-overview-render.mjs");
const { DeparturesScreen } =
  await import("../features/departures/components/departures-screen.tsx");
const reader = { actorId: "staff", roleId: "sales" };
const permissions = [
  "UI:dashboard/departures",
  "departure.get_all",
  "departure.update",
  "departure.delete",
];
const trip = {
  id: "c69ec2aa-b6a2-47ec-af9b-78af7bcd1f57",
  code: "KH-008",
  tourId: "aa4f00ae-7c8f-4ff0-a319-8ec3f7de72a9",
  tourTitle: "Mountain tour",
  departureDate: "2030-01-12",
  capacity: 10,
  priceVnd: 7900000,
  status: "open",
  heldSeats: 3,
  confirmedSeats: 4,
  remainingSeats: 3,
};

function render(locale, record = trip, grants = permissions) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, staleTime: Infinity },
    },
  });

  queryClient.setQueryData(
    [
      "departures",
      reader,
      "list",
      {
        locale,
        page: 1,
        limit: 10,
        search: "",
        sort: { sortBy: "departureDate", sortOrder: "asc" },
      },
    ],
    { items: [record], total: 1 },
  );

  return renderOverview(
    DeparturesScreen,
    { reader, permissions: grants },
    { locale, queryClient },
  );
}

test("departures show remaining seats and the complete seat breakdown in Vietnamese and English", () => {
  for (const locale of ["vi", "en"]) {
    const html = render(locale);

    assert.match(html, /text-destructive">3<\/span>\/10/);
    assert.match(html, locale === "vi" ? /Còn trống/ : /Seats left/);
    assert.doesNotMatch(html, /Chưa có giá|Fare unavailable/);
    assert.match(
      html,
      locale === "vi"
        ? /Tổng: 10 · Đang giữ còn hạn: 3 · Đã xác nhận: 4 · Còn lại: 3/
        : /Capacity: 10 · Active holds: 3 · Confirmed: 4 · Remaining: 3/,
    );

    const full = render(locale, {
      ...trip,
      heldSeats: 0,
      confirmedSeats: 10,
      remainingSeats: 0,
    });

    assert.match(full, /text-destructive">0<\/span>\/10/);
    assert.match(full, locale === "vi" ? />Mở</ : />Open</);
    assert.match(
      render(locale, { ...trip, remainingSeats: 8 }),
      /text-destructive">8<\/span>\/10/,
    );
    const available = render(locale, {
      ...trip,
      remainingSeats: 10,
      heldSeats: 0,
      confirmedSeats: 0,
      childPriceVnd: 0,
    });

    assert.match(available, />10\/10<\/span>/);
    assert.match(available, locale === "vi" ? /Miễn phí/ : /Free/);
  }
});

test("departures show separate sales and operations columns after the prices", () => {
  const html = render("vi", { ...trip, operationStatus: "preparing" });
  const row = html.match(/<tbody.*?<\/tbody>/s)?.[0] ?? "";
  const cells = Array.from(
    row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs),
    ([, body]) => body.replace(/<[^>]*>/g, ""),
  );
  const status = cells.indexOf("Mở");
  const date = cells.indexOf("12/01/2030");

  assert.ok(date >= 0 && status > date);
  assert.equal(cells[status + 1], "Chuẩn bị");
  const header = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";

  assert.deepEqual(
    Array.from(header.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs), ([, cell]) =>
      cell.replace(/<[^>]*>/g, "").trim(),
    ).slice(1, -1),
    [
      "Mã chuyến / Hành trình",
      "Khởi hành",
      "Còn trống",
      "Người lớn",
      "Trẻ em",
      "Em bé",
      "Mở bán",
      "Điều hành",
    ],
  );
});

test("departure management remains subject to the existing dashboard permissions", () => {
  for (const locale of ["vi", "en"]) {
    const html = render(locale, trip, [
      "UI:dashboard/departures",
      "departure.get_all",
    ]);

    assert.match(html, /KH-008/);
    assert.doesNotMatch(html, />Edit<|>Chỉnh sửa</);
    assert.doesNotMatch(
      render(locale, trip, ["departure.update"]),
      /KH-008|3\/10/,
    );
  }
});
