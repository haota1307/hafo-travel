import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardBusiness } =
  await import("../features/dashboard/components/dashboard-business.tsx");
const { getOverviewPeriods } =
  await import("../features/dashboard/overview-period.ts");
const { getOverviewPermissions } =
  await import("../features/dashboard/overview-permissions.ts");

const now = Date.parse("2026-12-12T02:15:00Z");
const orders = [
  "confirmed",
  "confirmed",
  "confirmed",
  "confirmed",
  "confirmed",
  "confirmed",
  "pending",
  "cancelled",
  "confirmed",
  "cancelled",
].map((status, index) => ({
  id: `order-${index}`,
  tourId: "sample",
  departureId: "december-trip",
  status,
  guestCount: 2,
  createdAt: Date.parse(
    index < 8 ? "2026-12-02T03:10:00Z" : "2026-11-02T03:10:00Z",
  ),
}));

function renderBusiness(
  preset,
  locale = "vi",
  selectedOrders = orders,
  destinations = ["bookings"],
) {
  return renderOverview(
    DashboardBusiness,
    {
      periods: getOverviewPeriods(now, { preset }),
      data: {
        orders: selectedOrders,
        departures: [],
        transactions: [],
        customers: [],
        inquiries: [],
        tours: [],
      },
      permissions: getOverviewPermissions([
        "UI:dashboard/bookings",
        "booking.get_all",
      ]),
    },
    { locale, destinations },
  );
}

function visibleText(html) {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

test("the dashboard shows the same order total in the card and booking status breakdown", () => {
  const december = renderBusiness("thisMonth");
  const decemberText = visibleText(december);

  assert.match(decemberText, /Đơn đặt tour 8 /);
  assert.match(decemberText, /Trạng thái đơn đặt tour Dữ liệu mẫu /);
  assert.match(decemberText, / 8 Tổng số đơn /);
  assert.match(decemberText, /Đã xác nhận 6 75\s?%/);
  assert.match(decemberText, /Chờ thanh toán 1 12,5\s?%/);
  assert.match(decemberText, /Đã hủy 1 12,5\s?%/);

  const november = visibleText(renderBusiness("lastMonth", "en"));

  assert.match(november, /Tour bookings 2 /);
  assert.match(november, /Booking status Sample data /);
  assert.match(november, / 2 Total bookings /);
  assert.match(november, /Confirmed 1 50%/);
  assert.match(november, /Awaiting payment 0 0%/);
  assert.match(november, /Cancelled 1 50%/);
});

test("a period without bookings shows an empty status chart", () => {
  const empty = renderBusiness("thisMonth", "en", []);

  assert.match(empty, />Booking status<.*?>No data in this period</s);
  assert.doesNotMatch(empty, /Awaiting payment|Cancelled|NaN/);
});

test("the status legend links to the localized booking filter when the period has matching bookings", () => {
  const december = renderBusiness("thisMonth");
  const legend = december.slice(december.indexOf(">Trạng thái đơn đặt tour<"));

  assert.match(legend, /href="\/vi\/dashboard\/bookings\?status=confirmed"/);
  assert.match(legend, /href="\/vi\/dashboard\/bookings\?status=pending"/);
  assert.match(legend, /href="\/vi\/dashboard\/bookings\?status=cancelled"/);

  const november = renderBusiness("lastMonth", "en");

  assert.match(november, /href="\/en\/dashboard\/bookings\?status=cancelled"/);
  assert.doesNotMatch(
    november,
    /href="\/en\/dashboard\/bookings\?status=pending"/,
  );

  const noDestination = renderBusiness("thisMonth", "vi", orders, []);
  const inactiveLegend = noDestination.slice(
    noDestination.indexOf(">Trạng thái đơn đặt tour<"),
  );

  assert.doesNotMatch(inactiveLegend, /href="\/vi\/dashboard\/bookings/);
});

test("the overview hides booking status when the employee cannot view bookings", async () => {
  const { DashboardOverview } =
    await import("../features/dashboard/components/dashboard-overview.tsx");
  const denied = renderOverview(
    DashboardOverview,
    {
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      today: "2026-12-12T02:15:00Z",
      permissions: ["UI:dashboard"],
    },
    { locale: "en", destinations: ["overview"] },
  );

  assert.match(
    denied,
    /You do not have permission to view overview statistics/,
  );
  assert.doesNotMatch(denied, /Booking status|Total bookings/);
});
