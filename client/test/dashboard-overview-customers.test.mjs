import assert from "node:assert/strict";
import { test } from "node:test";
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
const now = "2026-12-12T09:15:00+07:00";

test("customer page and list permission expose the new customer card and period selector", () => {
  const props = {
    inquiryReader: null,
    departureReader: null,
    retreatLabels: {},
    today: now,
  };
  const options = { locale: "en", destinations: ["overview", "customers"] };

  const allowed = renderOverview(
    DashboardOverview,
    { ...props, permissions: ["UI:dashboard", ...customerGrants] },
    options,
  );

  assert.match(allowed, /Reporting period.*This month.*Sample data/s);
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

test("new customer totals follow account creation dates across reporting periods", () => {
  const novemberCustomers = Array.from({ length: 10 }, (_, index) => ({
    createdAt: Date.parse("2026-11-01T00:00:00+07:00") + index,
  }));
  const decemberCustomers = Array.from({ length: 8 }, (_, index) => ({
    createdAt: Date.parse("2026-12-01T00:00:00+07:00") + index,
  }));
  const data = {
    customers: [
      ...novemberCustomers,
      { createdAt: Date.parse("2026-11-30T23:59:59+07:00") },
      ...decemberCustomers,
    ],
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
    periods: getOverviewPeriods(Date.parse(now), { preset: "thisMonth" }),
  });
  const november = renderOverview(DashboardBusiness, {
    data,
    permissions,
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
        customers: [],
        orders: [],
        departures: [],
        tours: [],
        transactions: [],
        inquiries: [],
      },
      permissions: getOverviewPermissions(customerGrants),
      periods: getOverviewPeriods(Date.parse(now), { preset: "thisMonth" }),
    },
    { locale: "en", destinations: ["overview", "customers"] },
  );

  assert.match(html, /New customers<\/h2><p[^>]*>0<\/p>/);
  assert.match(html, /No data in this period.*>0%</s);
  assert.doesNotMatch(html, /href="\/en\/dashboard\/customers"/);
});
