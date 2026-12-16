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
const november = Date.parse("2026-11-30T23:59:59+07:00");
const december = Date.parse("2026-12-01T00:00:00+07:00");
const tours = [
  ["ha-giang", "Khám phá Hà Giang", "Explore Ha Giang"],
  ["da-lat", "Nghỉ dưỡng Đà Lạt", "Da Lat Escape"],
  ["hoi-an", "Trải nghiệm Hội An", "Experience Hoi An"],
  ["ninh-binh", "Khám phá Ninh Bình", "Explore Ninh Binh"],
  ["ha-long", "Hành trình Hạ Long", "Ha Long Journey"],
  ["phu-quoc", "Nghỉ dưỡng Phú Quốc", "Phu Quoc Escape"],
].map(([id, vi, en]) => ({
  id: `ranking-${id}`,
  title: { vi, en },
  image: `/public-site/images/${id}-01.webp`,
}));
const orders = tours.map(({ id: tourId }, index) => ({
  id: `ranking-order-${index}`,
  tourId,
  departureId: "ranking-trip",
  createdAt: november,
  status: "confirmed",
  guestCount: 5,
}));
const transactions = [
  ...[12, 5, 4, 3, 2, 1].map((amount, index) => ({
    orderId: orders[index].id,
    occurredAt: index < 2 ? november : december,
    amount: amount * 1_000_000,
    kind: "payment",
    status: "successful",
  })),
  ...[
    [0, 3],
    [1, 5],
    [5, 1],
  ].map(([index, amount]) => ({
    orderId: orders[index].id,
    occurredAt: december,
    amount: amount * 1_000_000,
    kind: "refund",
    status: "successful",
  })),
  {
    orderId: orders[5].id,
    occurredAt: december,
    amount: 99_000_000,
    kind: "payment",
    status: "pending",
  },
];
const data = {
  tours,
  orders,
  transactions,
  inquiries: [],
  departures: [],
  customers: [],
};
const tourGrants = ["UI:dashboard/tours", "tour.get_all"];

function business(preset, grants, locale = "vi", records = data) {
  return renderOverview(
    DashboardBusiness,
    {
      data: records,
      periods: getOverviewPeriods(now, { preset }),
      permissions: getOverviewPermissions(grants),
    },
    { locale },
  );
}

function ranking(html, heading) {
  const match = html.match(new RegExp(`<h2[^>]*>${heading}</h2>.*?</ol>`, "s"));

  assert.ok(match, `Dashboard shows the ranked itineraries under ${heading}`);

  return match[0];
}

test("net revenue ranks up to five itineraries on successful transaction dates", () => {
  const grants = ["UI:dashboard/payments", ...tourGrants];
  const currentHtml = business("thisMonth", grants);
  const current = ranking(currentHtml, "Top 5 hành trình");

  assert.match(currentHtml, /Thực thu.*>1\.000\.000\sVND</s);
  assert.match(current, /Dữ liệu mẫu/);
  assert.match(current, /hoi-an-01\.webp/);
  assert.match(
    current,
    /Trải nghiệm Hội An<.*>4\.000\.000\sVND<.*Khám phá Ninh Bình<.*>3\.000\.000\sVND<.*Hành trình Hạ Long<.*>2\.000\.000\sVND<.*Nghỉ dưỡng Phú Quốc<.*>0\sVND<.*Khám phá Hà Giang<.*>-3\.000\.000\sVND</s,
  );
  assert.doesNotMatch(current, /Nghỉ dưỡng Đà Lạt|href=/);

  const previous = ranking(
    business("lastMonth", grants, "en"),
    "Top 5 itineraries",
  );

  assert.match(previous, /Sample data/);
  assert.match(
    previous,
    /Explore Ha Giang<.*>VND\s12,000,000<.*Da Lat Escape<.*>VND\s5,000,000</s,
  );
  assert.doesNotMatch(previous, /Experience Hoi An|href=/);
});

test("confirmed bookings rank itineraries by creation date and exclude other statuses", () => {
  const confirmed = [1, 6, 2, 5, 3, 4].flatMap((count, index) =>
    Array.from({ length: count }, (_, entry) => ({
      ...orders[index],
      id: "december-order-" + index + "-" + entry,
      createdAt: december,
    })),
  );
  const otherStatuses = ["pending", "cancelled"].map((status) => ({
    ...orders[0],
    id: "unconfirmed-order-" + status,
    createdAt: december,
    status,
  }));
  const html = business(
    "thisMonth",
    [...tourGrants, "UI:dashboard/bookings", "booking.get_all"],
    "en",
    {
      ...data,
      orders: [...orders, ...confirmed, ...otherStatuses],
    },
  );
  const top = ranking(html, "Top 5 itineraries");

  assert.match(html, /Tour bookings.*>23</s);
  assert.match(top, /Confirmed bookings/);
  assert.match(
    top,
    /Da Lat Escape<.*>6<.*Explore Ninh Binh<.*>5<.*Phu Quoc Escape<.*>4<.*Ha Long Journey<.*>3<.*Experience Hoi An<.*>2</s,
  );
  assert.doesNotMatch(top, /Explore Ha Giang|Net revenue|VND/);
});

test("inquiry-only access ranks all received statuses by date without displaying money", () => {
  const inquiries = [
    { tourId: tours[2].id, status: "new", createdAt: december },
    { tourId: tours[2].id, status: "closed", createdAt: december },
    { tourId: tours[1].id, status: "working", createdAt: december },
    { tourId: tours[1].id, status: "new", createdAt: november },
    { status: "closed", createdAt: december },
  ];
  const grants = [...tourGrants, "UI:dashboard/inquiries", "inquiry.get_all"];
  const records = { ...data, inquiries };
  const html = business("thisMonth", grants, "vi", records);
  const top = ranking(html, "Top 5 hành trình");

  assert.match(
    top,
    /Yêu cầu tư vấn.*Trải nghiệm Hội An<.*>2<.*Nghỉ dưỡng Đà Lạt<.*>1</s,
  );
  assert.match(
    html,
    /<\/ol>.*Thống kê yêu cầu tư vấn.*Yêu cầu tiếp nhận<.*>4</s,
  );
  assert.doesNotMatch(top, /VND|Thực thu|Đơn đã xác nhận|Hạ Long|<select/);

  const empty = business("today", grants, "en", records);

  assert.match(
    empty,
    /Top 5 itineraries.*Sample data.*No data in this period/s,
  );
  assert.doesNotMatch(empty, /Experience Hoi An|Da Lat Escape/);
});

test("the ranking selector offers only criteria granted alongside itinerary access", () => {
  const inquiry = ["UI:dashboard/inquiries", "inquiry.get_all"];
  const bookings = ["UI:dashboard/bookings", "booking.get_all"];
  const canRank = business(
    "lastMonth",
    [...tourGrants, ...bookings, ...inquiry],
    "en",
  );
  const top = ranking(canRank, "Top 5 itineraries");

  assert.match(
    top,
    /<select[^>]*aria-label="Rank by".*<option[^>]*selected="">Confirmed bookings<\/option>.*<option[^>]*>Inquiries<\/option>/s,
  );
  assert.doesNotMatch(top, /Net revenue|VND/);

  for (const grants of [tourGrants, bookings, [...bookings, tourGrants[0]]]) {
    assert.doesNotMatch(
      business("lastMonth", grants, "en"),
      /Top 5 itineraries/,
    );
  }
});
