import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

test("departure occupancy counts only confirmed seats and weights trips by capacity in the selected period", async () => {
  const { DashboardBusiness } =
    await import("../features/dashboard/components/dashboard-business.tsx");
  const { getOverviewPeriods } =
    await import("../features/dashboard/overview-period.ts");
  const { getOverviewPermissions } =
    await import("../features/dashboard/overview-permissions.ts");
  const now = Date.parse("2026-12-20T12:00:00+07:00");
  const data = {
    tours: [],
    customers: [],
    inquiries: [],
    transactions: [
      {
        orderId: "booked-in-november",
        occurredAt: Date.parse("2026-12-02T10:00:00+07:00"),
        amount: 10_000_000,
        kind: "payment",
        status: "successful",
      },
    ],
    departures: [
      {
        id: "december-10",
        tourId: "sample-tour",
        departAt: Date.parse("2026-12-10T08:00:00+07:00"),
        capacity: 10,
      },
      {
        id: "december-15",
        tourId: "sample-tour",
        departAt: Date.parse("2026-12-15T08:00:00+07:00"),
        capacity: 20,
      },
      {
        id: "january-05",
        tourId: "sample-tour",
        departAt: Date.parse("2027-01-05T08:00:00+07:00"),
        capacity: 30,
      },
    ],
    orders: [
      ["early-december", "december-10", "confirmed", 4, "2026-12-03"],
      ["booked-in-november", "december-15", "confirmed", 5, "2026-11-28"],
      ["late-december", "december-15", "confirmed", 15, "2026-12-10"],
      ["cancelled", "december-10", "cancelled", 2, "2026-12-03"],
      ["pending", "december-10", "pending", 3, "2026-12-03"],
      ["in-january", "january-05", "confirmed", 9, "2026-12-12"],
    ].map(([id, departureId, status, guestCount, createdOn]) => ({
      id,
      tourId: "sample-tour",
      departureId,
      status,
      guestCount,
      createdAt: Date.parse(createdOn + "T09:00:00+07:00"),
    })),
  };
  const permissions = getOverviewPermissions([
    "UI:dashboard/bookings",
    "UI:dashboard/departures",
    "departure.get_all",
  ]);

  const vietnamese = renderOverview(DashboardBusiness, {
    data,
    permissions,
    periods: getOverviewPeriods(now, { preset: "thisMonth" }),
  });

  assert.match(
    vietnamese,
    /<h2[^>]*>Tỷ lệ lấp đầy<\/h2>.*Dữ liệu mẫu.*Đã xác nhận 24\/30 chỗ.*>80%</s,
  );
  const progress = vietnamese.match(/<[^>]*\brole="progressbar"[^>]*>/)?.[0];

  assert.match(progress ?? "", /aria-valuenow="80"/);

  const november = renderOverview(DashboardBusiness, {
    data,
    permissions,
    periods: getOverviewPeriods(now, { preset: "lastMonth" }),
  });

  assert.match(
    november,
    /<h2[^>]*>Tỷ lệ lấp đầy<\/h2>.*Không có chuyến khởi hành trong kỳ/s,
  );
  assert.doesNotMatch(november, /role="progressbar"/);

  const english = renderOverview(
    DashboardBusiness,
    {
      data,
      permissions,
      periods: getOverviewPeriods(now, {
        preset: "custom",
        from: "2026-12-10",
        to: "2026-12-10",
      }),
    },
    { locale: "en" },
  );

  assert.match(
    english,
    /<h2[^>]*>Occupancy rate<\/h2>.*Sample data.*4\/10 seats confirmed.*>40%</s,
  );
});

test("overview hides occupancy when either viewing permission is missing", async () => {
  const { DashboardOverview } =
    await import("../features/dashboard/components/dashboard-overview.tsx");
  const props = {
    inquiryReader: null,
    departureReader: null,
    retreatLabels: {},
    today: "2026-12-20T05:00:00Z",
  };
  const bookings = "UI:dashboard/bookings";
  const departures = "UI:dashboard/departures";
  const readDepartures = "departure.get_all";

  for (const permissions of [
    [bookings],
    [bookings, departures],
    [bookings, readDepartures],
    [departures, readDepartures],
  ]) {
    const html = renderOverview(
      DashboardOverview,
      { ...props, permissions: ["UI:dashboard", ...permissions] },
      { locale: "en" },
    );

    assert.doesNotMatch(html, /Occupancy rate/);
  }

  const html = renderOverview(
    DashboardOverview,
    {
      ...props,
      permissions: ["UI:dashboard", bookings, departures, readDepartures],
    },
    { locale: "en" },
  );

  assert.match(html, /<h2[^>]*>Occupancy rate<\/h2>.*Sample data/s);
});
