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
  "UI:dashboard/departures",
  "departure.get_all",
];

function key(locale) {
  return [
    "overview",
    "occupancy",
    reader,
    reader,
    locale,
    "2026-10-31T17:00:00.000Z",
    "2026-12-12T17:00:00.000Z",
  ];
}

function renderOccupancy(locale, queryClient, grants = permissions) {
  return renderOverview(
    DashboardOverview,
    {
      bookingReader: reader,
      departureReader: reader,
      inquiryReader: null,
      retreatLabels: {},
      today: "2026-12-12T02:15:00Z",
      permissions: grants,
    },
    {
      locale,
      queryClient,
      destinations: ["overview", "bookings", "departures"],
    },
  );
}

test("overview shows real weighted departure occupancy and comparison, with independent upcoming seat progress in both languages", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(key(locale), {
      departures: [
        {
          id: "previous",
          departAt: Date.parse("2026-11-05T00:00:00+07:00"),
          capacity: 20,
          confirmedSeats: 5,
        },
        {
          id: "current",
          departAt: Date.parse("2026-12-05T00:00:00+07:00"),
          capacity: 10,
          confirmedSeats: 4,
        },
        {
          id: "full",
          departAt: Date.parse("2026-12-06T00:00:00+07:00"),
          capacity: 20,
          confirmedSeats: 20,
        },
      ],
    });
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
    queryClient.setQueryData(
      [
        "departures",
        reader,
        "list",
        { locale, page: 1, limit: 4, status: "open", upcoming: true },
      ],
      {
        total: 1,
        items: [
          {
            id: "upcoming",
            departureDate: "2026-12-15",
            tourTitle: "Real itinerary",
            capacity: 10,
            confirmedSeats: 4,
            heldSeats: 3,
            remainingSeats: 3,
            priceVnd: 1000000,
          },
        ],
      },
    );
    const html = renderOccupancy(locale, queryClient);
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

    assert.match(
      text,
      locale === "vi"
        ? /Tỷ lệ lấp đầy.*Đã xác nhận 24\/30 chỗ.*80%.*Kỳ so sánh.*Đã xác nhận 5\/20 chỗ.*25%/
        : /Occupancy rate.*24\/30 seats confirmed.*80%.*Previous period.*5\/20 seats confirmed.*25%/,
    );
    assert.match(html, /aria-valuenow="80"/);
    assert.match(html, /aria-valuenow="25"/);
    assert.match(
      text,
      locale === "vi"
        ? /Real itinerary.*Đã xác nhận 4\/10 chỗ.*40%/
        : /Real itinerary.*4\/10 seats confirmed.*40%/,
    );
    assert.match(html, /aria-valuenow="40"/);
    assert.doesNotMatch(html, /Sample data|Dữ liệu mẫu/);
  }
});

test("empty, failed and unauthorized occupancy never show sample or cached confirmed seat counts", async () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retryOnMount: false } },
    });
    queryClient.setQueryData(key(locale), { departures: [] });
    const empty = renderOccupancy(locale, queryClient);

    assert.equal(
      (
        empty.match(
          locale === "vi"
            ? /Không có chuyến khởi hành trong kỳ/g
            : /No departures in this period/g,
        ) ?? []
      ).length,
      2,
    );
    assert.doesNotMatch(
      empty,
      /role="progressbar"|NaN|Infinity|Sample data|Dữ liệu mẫu/,
    );

    queryClient.removeQueries({ queryKey: key(locale) });
    await assert.rejects(
      queryClient.fetchQuery({
        queryKey: key(locale),
        queryFn: () => Promise.reject(new Error("unavailable")),
        retry: false,
      }),
    );
    const failed = renderOccupancy(locale, queryClient);

    assert.match(
      failed,
      locale === "vi"
        ? /Không thể tải thống kê tỷ lệ lấp đầy/
        : /Could not load occupancy statistics/,
    );
    assert.match(
      failed,
      locale === "vi"
        ? /Thử tải lại thống kê tỷ lệ lấp đầy/
        : /Retry loading occupancy statistics/,
    );
    assert.doesNotMatch(failed, /role="progressbar"|Sample data|Dữ liệu mẫu/);

    queryClient.setQueryData(key(locale), {
      departures: [
        {
          id: "private",
          departAt: Date.parse("2026-12-05T00:00:00+07:00"),
          capacity: 10,
          confirmedSeats: 4,
        },
      ],
    });
    queryClient.setQueryData(
      [
        "departures",
        reader,
        "list",
        { locale, page: 1, limit: 4, status: "open", upcoming: true },
      ],
      {
        total: 1,
        items: [
          {
            id: "private",
            departureDate: "2026-12-15",
            tourTitle: "Real itinerary",
            capacity: 10,
            confirmedSeats: 4,
            heldSeats: 3,
            remainingSeats: 3,
            priceVnd: 1000000,
          },
        ],
      },
    );

    for (const denied of permissions) {
      const html = renderOccupancy(
        locale,
        queryClient,
        permissions.filter((grant) => grant !== denied),
      );

      assert.doesNotMatch(
        html,
        /<h2[^>]*>(Occupancy rate|Tỷ lệ lấp đầy)<\/h2>/,
      );

      if (denied === "booking.get_all" || denied === "UI:dashboard/bookings") {
        assert.doesNotMatch(
          html,
          /seats confirmed|Đã xác nhận 4\/10|role="progressbar"/,
        );
      }
    }
  }
});
