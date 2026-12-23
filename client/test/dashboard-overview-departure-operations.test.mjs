import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { DepartureOperationsScreen } =
  await import("../features/departure-operations/components/departure-operations-screen.tsx");
const { DepartureOperationLinkFiltersSchema } =
  await import("../features/departure-operations/departure-operations.schema.ts");
const { departureOperationPath } =
  await import("../features/departure-operations/departure-operations.paths.ts");
const reader = { actorId: "operator", roleId: "manager" };
const permissions = [
  "UI:dashboard",
  "UI:dashboard/departure-operations",
  "departure_operation.get_all",
];
const key = ["overview", "departure-operations", reader];
const period = {
  dateFrom: "2029-12-23",
  dateTo: "2029-12-29",
  missingMeetingDepartures: 2,
  missingPassengers: 9,
};

function render(locale, queryClient, grants = permissions) {
  return renderOverview(
    DashboardOverview,
    {
      departureOperationReader: reader,
      departureReader: null,
      inquiryReader: null,
      retreatLabels: {},
      today: "2029-12-22T17:00:00Z",
      permissions: grants,
    },
    {
      locale,
      queryClient,
      destinations: ["overview", "departure-operations"],
    },
  );
}

test("overview shows live departure operations counts and exact list links in both languages", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(key, period);
    const html = render(locale, queryClient);
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

    assert.match(
      text,
      locale === "vi"
        ? /Chuyến thiếu thông tin tập trung trong 7 ngày tới 2 Hành khách thiếu thông tin trong 7 ngày tới 9/
        : /Departures missing meeting details in the next 7 days 2 Passengers missing information in the next 7 days 9/,
    );
    const href = `/${locale}/dashboard/departure-operations?dateFrom=2029-12-23&amp;dateTo=2029-12-29&amp;excludeDeparted=true`;

    assert.ok(
      html.includes(
        `href="${href}&amp;missingMeeting=true&amp;hasConfirmedBookings=true"`,
      ),
    );
    assert.ok(html.includes(`href="${href}&amp;missingPassengers=true"`));
    assert.doesNotMatch(text, /Dữ liệu mẫu|Sample data/);

    for (const omitted of permissions) {
      const hidden = render(
        locale,
        queryClient,
        permissions.filter((grant) => grant !== omitted),
      );
      assert.doesNotMatch(
        hidden,
        /dateFrom=2029-12-23|Passengers missing information|Hành khách thiếu thông tin/,
      );
    }
  }
});

test("unavailable departure alerts show an error without counts or filter links", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryOnMount: false } },
  });
  await assert.rejects(
    queryClient.fetchQuery({
      queryKey: key,
      queryFn: () => Promise.reject(new Error("unavailable")),
    }),
  );

  const html = render("en", queryClient);
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

  assert.match(
    text,
    /Departures missing meeting details in the next 7 days Unavailable Passengers missing information in the next 7 days Unavailable/,
  );
  assert.doesNotMatch(html, /href="[^"]*departure-operations|Sample data/);
});

test("both overview links open the list at page one with the matching date and alert filters", () => {
  const locale = "en";
  const queryClient = new QueryClient();
  queryClient.setQueryData(key, period);
  const overview = render(locale, queryClient);
  const matches = overview.matchAll(
    /href="([^\"]+departure-operations\?[^\"]+)"/g,
  );
  const row = {
    id: "test-departure",
    code: "KH-017",
    tourTitle: "Departure A",
    departureDate: "2029-12-23",
    capacity: 10,
    confirmedSeats: 4,
    completePassengers: 1,
    missingPassengers: 3,
    operationStatus: "preparing",
  };

  for (const [match, expected] of [
    { missingMeeting: true, hasConfirmedBookings: true },
    { missingPassengers: true },
  ].entries()) {
    const link = matches.next().value?.[1];
    assert.ok(link, `link ${match + 1}`);
    const query = new URL(link.replaceAll("&amp;", "&"), "http://localhost")
      .searchParams;
    const initialFilters = DepartureOperationLinkFiltersSchema.parse(
      Object.fromEntries(query),
    );

    queryClient.setQueryData(
      [
        "departure-operations",
        reader,
        "list",
        {
          locale,
          page: 1,
          limit: 10,
          search: "",
          dateFrom: period.dateFrom,
          dateTo: period.dateTo,
          excludeDeparted: true,
          ...expected,
        },
      ],
      { items: [row], total: 1 },
    );
    const html = renderOverview(
      DepartureOperationsScreen,
      {
        reader,
        permissions,
        initialFilters,
      },
      { locale, queryClient, destinations: ["departure-operations"] },
    );

    assert.match(html, /KH-017/);
    assert.match(html, /Dec 23, 2029.*Dec 29, 2029/);
    assert.match(html, /Not yet departed/);
    assert.match(
      html,
      expected.missingMeeting
        ? /Has confirmed bookings/
        : /Needs attention.*Has missing information/,
    );
    queryClient.removeQueries({
      queryKey: ["departure-operations", reader, "list"],
    });
  }
});

test("departure operations keep four primary filters and open accessible records in the list", () => {
  const queryClient = new QueryClient();
  const id = "7b5acecc-942c-402a-b1b3-9094bda94904";
  queryClient.setQueryData(
    [
      "departure-operations",
      reader,
      "list",
      { locale: "en", page: 1, limit: 10, search: "", excludeDeparted: false },
    ],
    {
      items: [
        {
          id,
          code: "KH-017",
          tourTitle: "Departure A",
          departureDate: "2029-12-23",
          capacity: 10,
          confirmedSeats: 4,
          completePassengers: 1,
          missingPassengers: 3,
          operationStatus: "preparing",
        },
      ],
      total: 1,
    },
  );
  const html = renderOverview(
    DepartureOperationsScreen,
    { reader, permissions: [...permissions, "departure_operation.get_detail"] },
    { locale: "en", queryClient, destinations: ["departure-operations"] },
  );

  const filters = Array.from(
    html.matchAll(
      /<button[^>]*data-slot="popover-trigger"[^>]*>([\s\S]*?)<\/button>/g,
    ),
    ([, content]) => content.replace(/<[^>]*>/g, "").trim(),
  );

  assert.deepEqual(filters, [
    "Operations status",
    "Assigned operator",
    "Needs attention",
    "Departure date",
  ]);
  assert.match(html, /<button[^>]*><span[^>]*>KH-017<\/span>/);
  assert.equal(
    departureOperationPath(id),
    `/dashboard/departure-operations?record=${id}`,
  );
});
