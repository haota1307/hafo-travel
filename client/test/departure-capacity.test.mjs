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

    assert.match(html, /3\/10/);
    assert.match(html, locale === "vi" ? /Số chỗ còn lại/ : /Remaining seats/);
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

    assert.match(full, /0\/10/);
    assert.match(full, locale === "vi" ? />Mở</ : />Open</);
    assert.match(render(locale, { ...trip, remainingSeats: 2 }), /2\/10/);
  }
});

test("departure management remains subject to the existing dashboard permissions", () => {
  for (const locale of ["vi", "en"]) {
    const html = render(locale, trip, [
      "UI:dashboard/departures",
      "departure.get_all",
    ]);

    assert.match(html, /KH-008/);
    assert.doesNotMatch(html, /Edit departure|Sửa lịch khởi hành/);
    assert.doesNotMatch(
      render(locale, trip, ["departure.update"]),
      /KH-008|3\/10/,
    );
  }
});
