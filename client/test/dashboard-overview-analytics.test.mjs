import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";
import { QueryClient } from "@tanstack/react-query";

const { getOverviewSampleData } =
  await import("../features/dashboard/overview-sample-data.ts");
const reader = { actorId: "overview-staff", roleId: "overview-role" };

function bookingClient(locale) {
  const queryClient = new QueryClient();
  const data = getOverviewSampleData(Date.parse("2026-12-11T17:00:00Z"));
  queryClient.setQueryData(
    [
      "overview",
      "bookings",
      reader,
      locale,
      "2026-10-31T17:00:00.000Z",
      "2026-12-12T17:00:00.000Z",
    ],
    data,
  );

  return queryClient;
}

test("overview shows this month in Vietnam and hides statistics without viewing permission", async () => {
  const { DashboardOverview } =
    await import("../features/dashboard/components/dashboard-overview.tsx");
  const props = {
    bookingReader: reader,
    inquiryReader: null,
    departureReader: null,
    retreatLabels: {},
    today: "2026-12-11T17:30:00.000Z",
  };
  const html = renderOverview(
    DashboardOverview,
    {
      ...props,
      permissions: ["UI:dashboard", "UI:dashboard/bookings", "booking.get_all"],
    },
    {
      destinations: ["overview", "bookings"],
      queryClient: bookingClient("vi"),
    },
  );
  assert.match(html, /Tháng này/);
  assert.match(html, /01\/12\/2026 – 12\/12\/2026/);
  assert.match(html, /01\/11\/2026 – 12\/11\/2026/);
  assert.match(html, /Đơn đặt tour/);
  assert.match(html, /Lượt khách/);
  assert.doesNotMatch(html, /Dữ liệu mẫu/);
  assert.doesNotMatch(html, /Thực thu/);
  assert.match(html, /href="\/vi\/dashboard\/bookings\?status=confirmed"/);

  const denied = renderOverview(
    DashboardOverview,
    { ...props, permissions: ["UI:dashboard", "UI:dashboard/inquiries"] },
    { locale: "en", destinations: ["overview", "inquiries"] },
  );
  assert.match(
    denied,
    /You do not have permission to view overview statistics/,
  );
  assert.doesNotMatch(
    denied,
    /Tour bookings|Upcoming departures|Recent inquiries/,
  );
});

test("the displayed comparison period matches each preset and the inclusive custom range", async () => {
  const { OverviewPeriodFilter } =
    await import("../features/dashboard/components/overview-period-filter.tsx");
  const { getOverviewPeriods } =
    await import("../features/dashboard/overview-period.ts");
  const now = Date.parse("2026-12-12T02:15:00Z");

  for (const [selection, current, previous] of [
    [{ preset: "today" }, "12/12/2026 · đến 09:15", "11/12/2026 · đến 09:15"],
    [
      { preset: "last7Days" },
      "06/12/2026 – 12/12/2026",
      "29/11/2026 – 05/12/2026",
    ],
    [
      { preset: "last30Days" },
      "13/11/2026 – 12/12/2026",
      "14/10/2026 – 12/11/2026",
    ],
    [
      { preset: "lastMonth" },
      "01/11/2026 – 30/11/2026",
      "01/10/2026 – 31/10/2026",
    ],
    [
      { preset: "thisQuarter" },
      "01/10/2026 – 12/12/2026",
      "01/07/2026 – 12/09/2026",
    ],
    [
      { preset: "thisYear" },
      "01/01/2026 – 12/12/2026",
      "01/01/2025 – 12/12/2025",
    ],
    [
      { preset: "custom", from: "2026-11-28", to: "2026-11-30" },
      "28/11/2026 – 30/11/2026",
      "25/11/2026 – 27/11/2026",
    ],
  ]) {
    const html = renderOverview(OverviewPeriodFilter, {
      selection,
      periods: getOverviewPeriods(now, selection),
      onChange: () => {},
    });

    assert.ok(html.includes(current), selection.preset);
    assert.ok(html.includes(`So với ${previous}`), selection.preset);
  }
});

test("booking and guest cards use creation dates and compare against the previous period", async () => {
  const { DashboardBusiness } =
    await import("../features/dashboard/components/dashboard-business.tsx");
  const { getOverviewPeriods } =
    await import("../features/dashboard/overview-period.ts");
  const { getOverviewPermissions } =
    await import("../features/dashboard/overview-permissions.ts");
  const now = Date.parse("2026-12-12T02:15:00Z");
  const previous = Array.from({ length: 10 }, (_, index) => ({
    id: `previous-${index}`,
    tourId: "sample",
    departureId: "december-trip",
    status: index === 0 ? "confirmed" : "cancelled",
    guestCount: 5,
    createdAt: Date.parse("2026-11-02T03:10:00Z"),
  }));
  const current = Array.from({ length: 12 }, (_, index) => ({
    id: `current-${index}`,
    tourId: "sample",
    departureId: "december-trip",
    status: index < 2 ? "confirmed" : index < 10 ? "pending" : "cancelled",
    guestCount: 5,
    createdAt: Date.parse("2026-12-02T03:10:00Z"),
  }));
  const crossMonth = {
    id: "november-order",
    tourId: "sample",
    departureId: "december-trip",
    status: "confirmed",
    guestCount: 5,
    createdAt: Date.parse("2026-11-28T09:00:00+07:00"),
  };
  const data = {
    orders: [...previous, ...current, crossMonth],
    departures: [
      {
        id: "december-trip",
        tourId: "sample",
        departAt: Date.parse("2026-12-15T08:00:00+07:00"),
        capacity: 20,
      },
    ],
    transactions: [
      {
        orderId: crossMonth.id,
        occurredAt: Date.parse("2026-12-02T08:00:00+07:00"),
        amount: 10_000_000,
        kind: "payment",
        status: "successful",
      },
    ],
    customers: [],
    inquiries: [],
    tours: [],
  };
  const permissions = getOverviewPermissions([
    "UI:dashboard/bookings",
    "booking.get_all",
  ]);
  const options = { locale: "en", destinations: ["bookings"] };
  const month = renderOverview(
    DashboardBusiness,
    {
      periods: getOverviewPeriods(now, { preset: "thisMonth" }),
      data,
      permissions,
    },
    options,
  );

  assert.match(month, /Tour bookings.*>12<.*>\+20%<.*Guests.*>10<.*>\+100%</s);
  assert.match(month, /href="\/en\/dashboard\/bookings\?status=confirmed"/);

  const november = renderOverview(
    DashboardBusiness,
    {
      periods: getOverviewPeriods(now, { preset: "lastMonth" }),
      data,
      permissions,
    },
    options,
  );
  assert.match(november, /Tour bookings.*>11<.*>New<.*Guests.*>10<.*>New</s);

  const empty = renderOverview(
    DashboardBusiness,
    {
      periods: getOverviewPeriods(now, { preset: "thisMonth" }),
      data: { ...data, orders: [] },
      permissions,
    },
    options,
  );
  assert.match(empty, />No data in this period</);
  assert.match(empty, />0%<.*>0%</s);
  assert.doesNotMatch(empty, /href="\/en\/dashboard\/bookings/);
});

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");

function renderAt(today) {
  return renderOverview(
    DashboardOverview,
    {
      bookingReader: reader,
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      today,
      permissions: [
        "UI:dashboard/payments",
        "UI:dashboard/bookings",
        "booking.get_all",
      ],
    },
    {
      locale: "en",
      destinations: ["payments", "bookings"],
      queryClient: bookingClient("en"),
    },
  );
}

function bookingTotals(html) {
  return ["Tour bookings", "Guests"].map(
    (label) =>
      html.match(new RegExp(`${label}.*?</h2><p[^>]*>([^<]+)`, "s"))?.[1],
  );
}

test("reloading during the same Vietnam calendar day preserves the month-to-date booking metrics", () => {
  const morning = bookingTotals(renderAt("2026-12-12T00:00:00+07:00"));
  const evening = bookingTotals(renderAt("2026-12-12T23:59:59+07:00"));

  assert.ok(morning.every(Boolean));
  assert.deepEqual(morning, evening);
});

test("sample business cards describe the general list they open", () => {
  const html = renderAt("2026-12-12T12:00:00+07:00");

  assert.match(
    html,
    /title="Open the payments and refunds list"[^>]*href="\/en\/dashboard\/payments"/,
  );
  assert.match(
    html,
    /aria-label="Tour bookings\. Open the tour bookings list"[^>]*href="\/en\/dashboard\/bookings"/,
  );
  assert.match(
    html,
    /aria-label="Guests\. Open the confirmed tour bookings list"[^>]*href="\/en\/dashboard\/bookings\?status=confirmed"/,
  );
});
