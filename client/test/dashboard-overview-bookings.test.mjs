import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const reader = { actorId: "booking-manager", roleId: "manager" };
const permissions = [
  "UI:dashboard/bookings",
  "booking.get_all",
  "UI:dashboard/tours",
  "tour.get_all",
];
const orders = [
  {
    id: "past-trip",
    tourId: "real-tour",
    departureId: "past",
    createdAt: Date.parse("2026-11-02T03:00:00Z"),
    status: "confirmed",
    guestCount: 5,
  },
  {
    id: "confirmed",
    tourId: "real-tour",
    departureId: "future",
    createdAt: Date.parse("2026-11-30T17:00:00Z"),
    status: "confirmed",
    guestCount: 4,
  },
  {
    id: "pending",
    tourId: "real-tour",
    departureId: "future",
    createdAt: Date.parse("2026-12-02T03:00:00Z"),
    status: "pending",
    guestCount: 8,
  },
  {
    id: "cancelled",
    tourId: "real-tour",
    departureId: "future",
    createdAt: Date.parse("2026-12-03T03:00:00Z"),
    status: "cancelled",
    guestCount: 9,
  },
];

function renderBookings(locale, queryClient, grants = permissions) {
  return renderOverview(
    DashboardOverview,
    {
      bookingReader: reader,
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      permissions: grants,
      today: "2026-12-12T02:15:00Z",
    },
    { locale, queryClient, destinations: ["overview", "bookings", "tours"] },
  );
}

function key(locale) {
  return [
    "overview",
    "bookings",
    reader,
    locale,
    "2026-10-31T17:00:00.000Z",
    "2026-12-12T17:00:00.000Z",
  ];
}

test("the overview reads real bookings in both languages without sample booking labels", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(key(locale), {
      orders,
      tours: [
        {
          id: "real-tour",
          title: { vi: "Hành trình thật", en: "Real itinerary" },
          image: "",
        },
      ],
    });
    const html = renderBookings(locale, queryClient);
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

    assert.match(
      text,
      locale === "vi" ? /Đơn đặt tour 3 / : /Tour bookings 3 /,
    );
    assert.match(text, locale === "vi" ? /Lượt khách 4 / : /Guests 4 /);
    assert.match(
      text,
      locale === "vi" ? / 3 Tổng số đơn / : / 3 Total bookings /,
    );
    assert.match(text, /-20\s?%/);
    assert.doesNotMatch(text, /Sample data|Dữ liệu mẫu/);
    assert.match(
      html,
      new RegExp(`href="/${locale}/dashboard/bookings\\?status=confirmed"`),
    );
    assert.match(
      html,
      new RegExp(`href="/${locale}/dashboard/tours/real-tour"`),
    );

    const mixed = renderBookings(locale, queryClient, [
      ...permissions,
      "UI:dashboard/payments",
    ]);

    assert.match(
      mixed,
      locale === "vi" ? /Dữ liệu mẫu.*Thực thu/s : /Sample data.*Net revenue/s,
    );
  }
});

test("empty and failed booking data never become sample counts, and missing read permission hides the blocks", async () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retryOnMount: false } },
    });
    queryClient.setQueryData(key(locale), { orders: [], tours: [] });
    const empty = renderBookings(locale, queryClient)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ");

    assert.match(
      empty,
      locale === "vi" ? /Đơn đặt tour 0 / : /Tour bookings 0 /,
    );
    assert.match(empty, locale === "vi" ? /Lượt khách 0 / : /Guests 0 /);

    queryClient.removeQueries({ queryKey: key(locale) });
    await assert.rejects(
      queryClient.fetchQuery({
        queryKey: key(locale),
        queryFn: () => Promise.reject(new Error("unavailable")),
        retry: false,
      }),
    );
    const failed = renderBookings(locale, queryClient);

    assert.match(
      failed,
      locale === "vi"
        ? /Không thể tải thống kê đơn đặt tour/
        : /Could not load booking statistics/,
    );
    assert.match(
      failed,
      locale === "vi"
        ? /Thử tải lại thống kê đơn đặt tour/
        : /Retry loading booking statistics/,
    );
    assert.doesNotMatch(
      failed,
      /Sample data|Dữ liệu mẫu|Total bookings|Tổng số đơn/,
    );

    const denied = renderBookings(locale, queryClient, [
      "UI:dashboard/bookings",
    ]);

    assert.doesNotMatch(
      denied,
      /Booking status|Trạng thái đơn đặt tour|Could not load|Không thể tải/,
    );
    assert.match(
      denied,
      locale === "vi"
        ? /chưa có quyền xem thống kê/
        : /do not have permission to view overview statistics/,
    );
  }
});
