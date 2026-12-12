import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardBusiness } =
  await import("../features/dashboard/components/dashboard-business.tsx");
const { getOverviewPeriods } =
  await import("../features/dashboard/overview-period.ts");
const { getOverviewPermissions } =
  await import("../features/dashboard/overview-permissions.ts");

const now = Date.parse("2026-12-12T09:15:00+07:00");
const order = {
  id: "november-order",
  tourId: "sample",
  departureId: "december-trip",
  status: "confirmed",
  guestCount: 5,
  createdAt: Date.parse("2026-11-28T09:00:00+07:00"),
};
const historicalOrder = {
  ...order,
  id: "historical-order",
  createdAt: Date.parse("2026-09-28T09:00:00+07:00"),
};

const data = {
  orders: [order, historicalOrder],
  departures: [
    {
      id: order.departureId,
      tourId: order.tourId,
      departAt: Date.parse("2026-12-15T08:00:00+07:00"),
      capacity: 20,
    },
  ],
  transactions: [],
  customers: [],
  inquiries: [],
  tours: [],
};

function transaction(
  kind,
  occurredAt,
  amount,
  { status = "successful", orderId = order.id } = {},
) {
  return {
    orderId,
    occurredAt: Date.parse(occurredAt),
    amount,
    kind,
    status,
  };
}

function renderRevenue(selection, transactions, locale = "vi") {
  return renderOverview(
    DashboardBusiness,
    {
      periods: getOverviewPeriods(now, selection),
      data: { ...data, transactions },
      permissions: getOverviewPermissions(["UI:dashboard/payments"]),
    },
    { locale, destinations: ["overview", "payments"] },
  );
}

test("the net revenue card accounts for collection and refund in their respective periods", () => {
  const transactions = [
    transaction("payment", "2026-11-30T23:59:59+07:00", 10_000_000),
    transaction("refund", "2026-12-01T00:00:00+07:00", 3_000_000),
    transaction("payment", "2026-12-02T08:00:00+07:00", 40_000_000, {
      status: "pending",
    }),
  ];
  const novemberSelection = { preset: "lastMonth" };
  const november = renderRevenue(novemberSelection, transactions);
  const december = renderRevenue({ preset: "thisMonth" }, transactions);

  assert.match(november, /Thực thu.*>10\.000\.000\sVND</s);
  assert.match(november, /Đã thu.*>10\.000\.000\sVND<.*Đã hoàn.*>0\sVND</s);
  assert.match(december, /Thực thu.*>-3\.000\.000\sVND</s);
  assert.match(december, /Đã thu.*>0\sVND<.*Đã hoàn.*>3\.000\.000\sVND</s);
  assert.match(december, /Dữ liệu mẫu/);
  assert.match(december, /href="\/vi\/dashboard\/payments"/);
  assert.doesNotMatch(december, /Đơn đặt tour|Lượt khách/);
  assert.equal(renderRevenue(novemberSelection, transactions), november);
});

test("revenue is attributed to the payment date and compares a negative prior value in VND", () => {
  const html = renderRevenue(
    { preset: "thisMonth" },
    [
      transaction("payment", "2026-10-30T11:00:00+07:00", 3_000_000, {
        orderId: historicalOrder.id,
      }),
      transaction("refund", "2026-11-01T10:00:00+07:00", 3_000_000, {
        orderId: historicalOrder.id,
      }),
      transaction("payment", "2026-12-02T08:00:00+07:00", 2_000_000),
    ],
    "en",
  );

  assert.match(html, /Net revenue.*>VND\s2,000,000</s);
  assert.match(html, /Collected.*>VND\s2,000,000<.*Refunded.*>VND\s0</s);
  assert.match(html, />\+VND\s5,000,000</);
  assert.match(html, /href="\/en\/dashboard\/payments"/);
});

test("revenue compares a positive prior value by percentage and disables empty-period links", () => {
  const october = transaction(
    "payment",
    "2026-10-01T09:00:00+07:00",
    8_000_000,
    { orderId: historicalOrder.id },
  );
  const november = transaction(
    "payment",
    "2026-11-02T09:00:00+07:00",
    10_000_000,
    { orderId: historicalOrder.id },
  );
  const month = renderRevenue({ preset: "lastMonth" }, [october, november]);
  const empty = renderRevenue({ preset: "thisMonth" }, [], "en");
  const newValue = renderRevenue({ preset: "lastMonth" }, [november], "en");

  assert.match(month, />\+25%/);
  assert.match(newValue, />New</);
  assert.match(empty, />0%</);
  assert.match(empty, /No data in this period/);
  assert.doesNotMatch(empty, /href="\/en\/dashboard\/payments/);
});

test("a user with only the payment permission sees the net revenue and period selector", async () => {
  const { DashboardOverview } =
    await import("../features/dashboard/components/dashboard-overview.tsx");
  const html = renderOverview(
    DashboardOverview,
    {
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      today: "2026-12-12T09:15:00+07:00",
      permissions: ["UI:dashboard", "UI:dashboard/payments"],
    },
    { locale: "en", destinations: ["overview", "payments"] },
  );

  assert.match(html, /This month/);
  assert.match(html, /Net revenue.*VND.*Collected.*Refunded/s);
  assert.match(html, /Sample data/);
  assert.doesNotMatch(html, /Tour bookings|Guests|You do not have permission/);
});
