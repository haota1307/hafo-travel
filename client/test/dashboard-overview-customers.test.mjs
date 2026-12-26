import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { DashboardBusiness } =
  await import("../features/dashboard/components/dashboard-business.tsx");
const { getOverviewPeriods } =
  await import("../features/dashboard/overview-period.ts");
const { getOverviewPermissions } =
  await import("../features/dashboard/overview-permissions.ts");

const customerGrants = ["UI:dashboard/customers", "customer.get_all"];
const reader = { actorId: "customer-manager", roleId: "manager" };
const now = "2026-12-12T09:15:00+07:00";

test("customer page and list permission expose the new customer card and period selector", () => {
  const props = {
    customerReader: reader,
    inquiryReader: null,
    departureReader: null,
    retreatLabels: {},
    today: now,
  };
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    [
      "overview",
      "customers",
      reader,
      getOverviewPeriods(Date.parse(now), { preset: "thisMonth" }),
    ],
    {
      current: 8,
      previous: 10,
      buckets: [{ start: Date.parse("2026-11-30T17:00:00Z"), count: 8 }],
    },
  );
  const options = {
    locale: "en",
    destinations: ["overview", "customers"],
    queryClient,
  };

  const allowed = renderOverview(
    DashboardOverview,
    { ...props, permissions: ["UI:dashboard", ...customerGrants] },
    options,
  );

  assert.match(allowed, /Reporting period.*This month/s);
  assert.match(allowed, /New customers.*?<\/h2><p[^>]*>8<\/p>.*>-20%</s);
  assert.doesNotMatch(allowed, /Sample data/);
  assert.match(allowed, /href="\/en\/dashboard\/customers"[^>]*>New customers/);
  assert.doesNotMatch(allowed, /Tour bookings|Net revenue|permission to view/);
  assert.equal(
    renderOverview(
      DashboardOverview,
      { ...props, permissions: ["UI:dashboard", ...customerGrants] },
      options,
    ),
    allowed,
  );

  for (const grant of customerGrants) {
    const denied = renderOverview(
      DashboardOverview,
      { ...props, permissions: ["UI:dashboard", grant] },
      options,
    );

    assert.match(denied, /permission to view overview statistics/);
    assert.doesNotMatch(denied, /New customers|\/en\/dashboard\/customers/);
  }
});

test("the customer card uses the selected period totals independently of guest counts", () => {
  const data = {
    orders: [
      {
        id: "december-order",
        tourId: "sample-tour",
        departureId: "december-trip",
        status: "confirmed",
        guestCount: 5,
        createdAt: Date.parse("2026-12-02T08:00:00+07:00"),
      },
    ],
    departures: [],
    tours: [],
    transactions: [],
    inquiries: [],
  };
  const permissions = getOverviewPermissions([
    ...customerGrants,
    "UI:dashboard/bookings",
    "booking.get_all",
  ]);

  const december = renderOverview(DashboardBusiness, {
    data,
    permissions,
    customerData: { current: 8, previous: 10, buckets: [] },
    periods: getOverviewPeriods(Date.parse(now), { preset: "thisMonth" }),
  });
  const november = renderOverview(DashboardBusiness, {
    data,
    permissions,
    customerData: { current: 11, previous: 0, buckets: [] },
    periods: getOverviewPeriods(Date.parse(now), { preset: "lastMonth" }),
  });

  assert.match(december, /Lượt khách.*?<\/h2><p[^>]*>5<\/p>/s);
  assert.match(december, /Khách hàng mới.*?<\/h2><p[^>]*>8<\/p>.*>-20%</s);
  assert.match(
    december,
    /href="\/vi\/dashboard\/customers"[^>]*>Khách hàng mới/,
  );
  assert.match(november, /Khách hàng mới.*?<\/h2><p[^>]*>11<\/p>.*>Mới</s);
});

test("an empty customer period shows 0% and keeps the list link disabled", () => {
  const html = renderOverview(
    DashboardBusiness,
    {
      data: {
        orders: [],
        departures: [],
        tours: [],
        transactions: [],
        inquiries: [],
      },
      permissions: getOverviewPermissions(customerGrants),
      customerData: { current: 0, previous: 0, buckets: [] },
      periods: getOverviewPeriods(Date.parse(now), { preset: "thisMonth" }),
    },
    { locale: "en", destinations: ["overview", "customers"] },
  );

  assert.match(html, /New customers<\/h2><p[^>]*>0<\/p>/);
  assert.match(html, /No data in this period.*>0%</s);
  assert.doesNotMatch(html, /href="\/en\/dashboard\/customers"/);
});
