import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";
import { QueryClient } from "@tanstack/react-query";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { DashboardBusiness } =
  await import("../features/dashboard/components/dashboard-business.tsx");
const { getOverviewPeriods } =
  await import("../features/dashboard/overview-period.ts");
const { getOverviewPermissions } =
  await import("../features/dashboard/overview-permissions.ts");

function renderDashboard(permissions, locale = "vi") {
  const reader = { actorId: "trend-staff", roleId: "trend-role" };
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    [
      "overview",
      "bookings",
      reader,
      locale,
      "2026-10-31T17:00:00.000Z",
      "2026-12-12T17:00:00.000Z",
    ],
    { orders: [], tours: [] },
  );

  const empty = {
    collectedAmount: 0,
    refundedAmount: 0,
    netAmount: 0,
    buckets: [],
  };
  queryClient.setQueryData(
    [
      "overview",
      "payments",
      reader,
      getOverviewPeriods(Date.parse("2026-12-12T02:15:00Z"), {
        preset: "thisMonth",
      }),
    ],
    { current: empty, previous: empty },
  );

  return renderOverview(
    DashboardOverview,
    {
      bookingReader: reader,
      paymentReader: reader,
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      today: "2026-12-12T02:15:00Z",
      permissions: ["UI:dashboard", ...permissions],
    },
    { locale, queryClient },
  );
}

function tabLabels(html) {
  return Array.from(
    html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g),
    ([, label]) => label,
  );
}

test("the dashboard shows only the business trend tabs the employee can view", () => {
  const bookings = renderDashboard([
    "UI:dashboard/bookings",
    "booking.get_all",
  ]);

  assert.match(bookings, />Thống kê kinh doanh</);
  assert.deepEqual(tabLabels(bookings), ["Đơn đặt tour", "Lượt khách"]);
  assert.doesNotMatch(bookings, /Thực thu|Đã hoàn|Đã thu/);

  const payments = renderDashboard(
    ["UI:dashboard/transactions", "payment.read"],
    "en",
  );

  assert.match(payments, />Business trends</);
  assert.deepEqual(tabLabels(payments), ["Net revenue"]);
  assert.doesNotMatch(payments, /Booking status|Tour bookings|Guests/);

  const denied = renderDashboard([], "en");

  assert.doesNotMatch(denied, /Business trends/);
});

test("the trend chart can compare with a populated previous period and describes an empty comparison", () => {
  const now = Date.parse("2026-12-12T02:15:00Z");
  const emptyPeriod = {
    collectedAmount: 0,
    refundedAmount: 0,
    netAmount: 0,
    buckets: [],
  };

  function renderTrend(previous) {
    const html = renderOverview(
      DashboardBusiness,
      {
        periods: getOverviewPeriods(now, { preset: "thisMonth" }),
        paymentData: { current: emptyPeriod, previous },
        data: {
          orders: [],
          departures: [],
          transactions: [],
          customers: [],
          inquiries: [],
          tours: [],
        },
        permissions: getOverviewPermissions([
          "UI:dashboard/transactions",
          "payment.read",
        ]),
      },
      { locale: "en" },
    );

    return html.slice(html.indexOf(">Business trends<"));
  }

  const comparison = renderTrend({
    collectedAmount: 3_000_000,
    refundedAmount: 0,
    netAmount: 3_000_000,
    buckets: [{ start: Date.parse("2026-11-01T17:00:00Z"), amount: 3_000_000 }],
  });

  assert.doesNotMatch(comparison, />Sample data</);
  assert.match(comparison, />Current period</);
  assert.match(comparison, />Previous period</);
  assert.doesNotMatch(comparison, />No data in this period</);

  const empty = renderTrend(emptyPeriod);

  assert.match(empty, />No data in this period</);
  assert.doesNotMatch(empty, />Previous period</);
});
