import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { CustomerBookings } =
  await import("../features/customer-bookings/components/customer-bookings.tsx");
const { customerBookingsQueryKeys } =
  await import("../features/customer-bookings/customer-bookings.queries.ts");

const item = {
  id: "7ad83039-e010-48dd-bda5-317eb9d17f4c",
  code: "DT-010",
  tourTitle: "Mountain day trip",
  departureDate: "2030-01-12",
  guestCount: 4,
  totalVnd: 21700000,
  status: "confirmed",
  tripPhase: "upcoming",
  image: { url: "https://example.com/tour.jpg", width: 400, height: 300 },
};

function render(locale, tab, data) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, staleTime: Infinity },
    },
  });
  const userId = "customer-a";
  const queryKey = customerBookingsQueryKeys.list(userId, locale);

  if (data) {
    queryClient.setQueryData(queryKey, data);
  }

  if (data instanceof Error) {
    queryClient.getQueryCache().find({ queryKey }).setState({
      data: undefined,
      status: "error",
      fetchStatus: "idle",
      error: data,
    });
  }

  return renderOverview(
    CustomerBookings,
    { userId, tab },
    { locale, queryClient },
  );
}

test("the account renders localized tour cards and detail links", () => {
  for (const [locale, heading, status, guests] of [
    ["vi", "Tour đã đặt", "Đã xác nhận", "4 khách"],
    ["en", "Booked tours", "Confirmed", "4 guests"],
  ]) {
    const html = render(locale, "all", { items: [item] });

    assert.ok(html.includes(heading));
    assert.ok(html.includes(status));
    assert.ok(html.includes(guests));
    assert.ok(html.includes(item.code));
    assert.ok(html.includes(item.tourTitle));
    assert.ok(html.includes("2030"));
    assert.match(html, /21[,.]700[,.]000/);
    assert.ok(html.includes(item.image.url));
    assert.ok(html.includes(`href="/${locale}/account/bookings/${item.id}"`));
  }
});

test("only verified bookings link directly to the review form", () => {
  for (const [locale, action] of [
    ["vi", "Đánh giá hành trình"],
    ["en", "Review your trip"],
  ]) {
    const trip = { ...item, tripPhase: "completed" };
    const html = render(locale, "completed", {
      items: [{ ...trip, canReview: true }],
    });

    assert.ok(html.includes(action));
    assert.ok(
      html.includes(`href="/${locale}/account/bookings/${trip.id}#review"`),
    );
    assert.ok(!render(locale, "completed", { items: [trip] }).includes(action));
  }
});

test("the account filters select matching orders in both languages", () => {
  const items = [
    item,
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f52",
      code: "DT-016",
      tripPhase: "gathering",
    },
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f4d",
      code: "DT-011",
      status: "pending",
      tripPhase: undefined,
    },
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f4e",
      code: "DT-012",
      tripPhase: "in_progress",
    },
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f4f",
      code: "DT-013",
      tripPhase: "completed",
    },
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f50",
      code: "DT-014",
      status: "cancelled",
      tripPhase: undefined,
    },
    {
      ...item,
      id: "7ad83039-e010-48dd-bda5-317eb9d17f51",
      code: "DT-015",
      tripPhase: undefined,
    },
  ];
  const tabs = [
    ["all", "Tất cả", "All", items.map(({ code }) => code)],
    ["pending", "Chờ thanh toán", "Awaiting payment", ["DT-011"]],
    ["upcoming", "Sắp khởi hành", "Upcoming", ["DT-010"]],
    ["gathering", "Đang tập trung", "Gathering", ["DT-016"]],
    ["in_progress", "Đang diễn ra", "In progress", ["DT-012"]],
    ["completed", "Đã hoàn thành", "Completed", ["DT-013"]],
    ["cancelled", "Đã hủy", "Cancelled", ["DT-014"]],
  ];

  for (const locale of ["vi", "en"]) {
    const all = render(locale, "all", { items });

    for (const [value, vi, en, codes] of tabs) {
      const href = `/${locale}/account${value === "all" ? "" : `?bookings=${value}`}`;
      const label = locale === "vi" ? vi : en;
      assert.match(
        all,
        new RegExp(
          `<a[^>]*href="${href.replace("?", "\\?")}"[^>]*>${label}</a>`,
        ),
      );

      const selected = render(locale, value, { items });
      assert.match(
        selected,
        new RegExp(`<a[^>]*aria-current="page"[^>]*>${label}</a>`),
      );
      assert.deepEqual(selected.match(/DT-\d{3}/g), codes);
    }
  }
});

test("the account shows loading, empty lists and retryable errors in both languages", () => {
  for (const [locale, loading, empty, emptyTab, error, retry] of [
    [
      "vi",
      "Đang tải đơn đặt tour",
      "Bạn chưa đặt tour nào.",
      "Không có đơn trong mục này.",
      "Không tải được danh sách đơn đặt tour.",
      "Thử lại",
    ],
    [
      "en",
      "Loading bookings",
      "You haven’t booked any tours yet.",
      "No bookings in this tab.",
      "Bookings could not be loaded.",
      "Try again",
    ],
  ]) {
    assert.ok(render(locale, "all").includes(loading));
    assert.ok(render(locale, "all", { items: [] }).includes(empty));
    assert.ok(
      render(locale, "cancelled", { items: [item] }).includes(emptyTab),
    );

    const failed = render(locale, "all", new Error("Network unavailable"));
    assert.ok(failed.includes(error));
    assert.ok(failed.includes(retry));
  }
});
