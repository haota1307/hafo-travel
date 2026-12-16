import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { inquiriesQueryKeys } =
  await import("../features/inquiries/inquiries.queries.ts");

const reader = { actorId: "dashboard-staff", roleId: "dashboard-role" };
const departureList = [
  "departures",
  reader,
  "list",
  { locale: "en", page: 1, limit: 4, status: "open", upcoming: true },
];
const overviewKey = inquiriesQueryKeys.overview(reader);

function renderOperations(queryClient, options = {}) {
  return renderOverview(
    DashboardOverview,
    {
      inquiryReader: reader,
      departureReader: reader,
      retreatLabels: { "ha-giang": "Explore Ha Giang" },
      permissions: [
        "UI:dashboard/inquiries",
        "inquiry.get_all",
        "UI:dashboard/departures",
        "departure.get_all",
      ],
      today: "2026-12-12T02:00:00Z",
      ...options,
    },
    { locale: "en", destinations: ["inquiries", "departures"], queryClient },
  );
}

function departure(overrides = {}) {
  return {
    id: "december-departure",
    tourTitle: "Explore Ha Giang",
    departureDate: "2026-12-15",
    priceVnd: 4_000_000,
    capacity: 10,
    ...overrides,
  };
}

test("an inquiry failure marks its cards and offers one retry while real departures remain visible", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryOnMount: false } },
  });

  await assert.rejects(
    queryClient.fetchQuery({
      queryKey: overviewKey,
      queryFn: () => Promise.reject(new Error("unavailable")),
      retry: false,
    }),
  );
  queryClient.setQueryData(departureList, { items: [departure()], total: 1 });

  const html = renderOperations(queryClient);
  const operations = html.slice(
    html.indexOf('aria-labelledby="dashboard-operations-heading"'),
  );

  assert.equal((operations.match(/>Unavailable</g) ?? []).length, 3);
  assert.equal(
    (operations.match(/aria-label="Retry loading recent inquiries"/g) ?? [])
      .length,
    1,
  );
  assert.match(operations, /Could not load recent inquiries/);
  assert.match(operations, /Explore Ha Giang.*10 seats/s);
  assert.doesNotMatch(
    operations,
    /Retry loading upcoming departures|role="progressbar"/,
  );
});

test("departure-only staff see actual capacity, and authorized booking readers see real confirmed seats when supplied", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(departureList, {
    items: [departure({ confirmedSeats: 0 })],
    total: 1,
  });
  const permissions = ["UI:dashboard/departures", "departure.get_all"];
  const options = { inquiryReader: null, permissions };
  const departureOnly = renderOperations(queryClient, options);

  assert.match(departureOnly, /Explore Ha Giang.*10 seats/s);
  assert.doesNotMatch(
    departureOnly,
    /do not have permission|role="progressbar"|seats confirmed/,
  );

  const withBookings = renderOperations(queryClient, {
    ...options,
    permissions: [...permissions, "UI:dashboard/bookings", "booking.get_all"],
  });
  const operations = withBookings.slice(
    withBookings.indexOf('aria-labelledby="dashboard-operations-heading"'),
  );

  assert.match(operations, /0\/10 seats confirmed.*>0%/s);
  const progress = operations.match(/<[^>]*\brole="progressbar"[^>]*>/)?.[0];

  assert.match(progress ?? "", /aria-valuenow="0"/);
  assert.match(
    operations,
    /href="\/en\/dashboard\/departures\?record=december-departure"/,
  );
});
