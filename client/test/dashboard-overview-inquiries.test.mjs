import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

test("inquiry statistics count the received requests in the selected period", async () => {
  const { DashboardBusiness } =
    await import("../features/dashboard/components/dashboard-business.tsx");
  const { getOverviewPeriods } =
    await import("../features/dashboard/overview-period.ts");
  const { getOverviewPermissions } =
    await import("../features/dashboard/overview-permissions.ts");
  const now = Date.parse("2026-12-12T02:15:00Z");
  const receivedInDecember = [
    "new",
    "new",
    "working",
    "working",
    "working",
    "closed",
    "closed",
    "closed",
    "closed",
    "closed",
  ].map((status, index) => ({
    createdAt: Date.parse("2026-12-01T00:00:00+07:00") + index,
    status,
    tourId: index < 5 ? "sample-tour" : undefined,
    ownerUserId: index % 2 === 0 ? "agent" : undefined,
    followUp: index % 3 === 0 ? "2027-01-15" : undefined,
  }));
  const data = {
    inquiries: [
      ...receivedInDecember,
      {
        createdAt: Date.parse("2026-11-30T23:59:59+07:00"),
        status: "working",
      },
    ],
    orders: [],
    departures: [],
    tours: [],
    transactions: [],
    customers: [],
  };
  const permissions = getOverviewPermissions([
    "UI:dashboard/inquiries",
    "inquiry.get_all",
  ]);

  const december = renderOverview(DashboardBusiness, {
    data,
    permissions,
    periods: getOverviewPeriods(now, { preset: "thisMonth" }),
  });

  assert.match(december, /Thống kê yêu cầu tư vấn.*Dữ liệu mẫu/s);
  assert.match(december, /Yêu cầu tiếp nhận<.*>10<.*Tỷ lệ đã tư vấn<.*>50%</s);
  assert.match(
    december,
    /Chưa tư vấn<.*>2<.*Đang tư vấn<.*>3<.*Đã tư vấn<.*>5</s,
  );
  assert.doesNotMatch(december, /Đơn đặt tour|Lượt khách|Tỷ lệ chuyển đổi/);

  const november = renderOverview(
    DashboardBusiness,
    {
      data,
      permissions,
      periods: getOverviewPeriods(now, { preset: "lastMonth" }),
    },
    { locale: "en" },
  );

  assert.match(november, /Inquiry statistics.*Sample data/s);
  assert.match(
    november,
    /Inquiries received<.*>1<.*Consultation completion rate<.*>0%</s,
  );
  assert.match(
    november,
    /Awaiting consultation<.*>0<.*In progress<.*>1<.*Consultation completed<.*>0</s,
  );
});

test("a period with no inquiries shows an empty state without a completion rate", async () => {
  const { DashboardBusiness } =
    await import("../features/dashboard/components/dashboard-business.tsx");
  const { getOverviewPeriods } =
    await import("../features/dashboard/overview-period.ts");
  const { getOverviewPermissions } =
    await import("../features/dashboard/overview-permissions.ts");
  const now = Date.parse("2026-12-12T02:15:00Z");
  const html = renderOverview(
    DashboardBusiness,
    {
      data: {
        inquiries: [
          {
            createdAt: Date.parse("2026-12-01T09:00:00+07:00"),
            status: "closed",
          },
        ],
        orders: [],
        departures: [],
        tours: [],
        transactions: [],
        customers: [],
      },
      permissions: getOverviewPermissions([
        "UI:dashboard/inquiries",
        "inquiry.get_all",
      ]),
      periods: getOverviewPeriods(now, { preset: "lastMonth" }),
    },
    { locale: "en" },
  );

  assert.match(
    html,
    /Inquiry statistics.*Sample data.*No data in this period/s,
  );
  assert.doesNotMatch(html, /Consultation completion rate|NaN|Infinity/);
});

test("inquiry page and list permission expose statistics alongside live operations", async () => {
  const { DashboardOverview } =
    await import("../features/dashboard/components/dashboard-overview.tsx");
  const { QueryClient } = await import("@tanstack/react-query");
  const { inquiriesQueryKeys } =
    await import("../features/inquiries/inquiries.queries.ts");
  const props = {
    inquiryReader: null,
    departureReader: null,
    retreatLabels: {},
    today: "2026-12-12T02:15:00Z",
  };
  const reader = { actorId: "inquiry-agent", roleId: "advisor" };
  const queryClient = new QueryClient();
  const options = {
    locale: "en",
    destinations: ["overview", "inquiries"],
    queryClient,
  };

  queryClient.setQueryData(inquiriesQueryKeys.overview(reader), {
    newCount: 73,
    unassignedCount: 14,
    followUpCount: 12,
    recent: [
      {
        id: "live-inquiry-3",
        name: "Jamie Nguyen",
        status: "working",
        createdAt: "2026-12-12T01:00:00Z",
      },
    ],
  });

  const allowed = renderOverview(
    DashboardOverview,
    {
      ...props,
      inquiryReader: reader,
      permissions: [
        "UI:dashboard",
        "UI:dashboard/inquiries",
        "inquiry.get_all",
      ],
    },
    options,
  );

  assert.match(
    allowed,
    /Reporting period.*This month.*Inquiry statistics.*Sample data/s,
  );
  assert.match(
    allowed,
    /New inquiries<.*>73<.*Recent inquiries.*Jamie Nguyen/s,
  );
  assert.match(
    allowed,
    /href="\/en\/dashboard\/inquiries\?record=live-inquiry-3"/,
  );
  assert.equal(allowed.match(/Sample data/g)?.length, 1);

  for (const permission of ["UI:dashboard/inquiries", "inquiry.get_all"]) {
    const denied = renderOverview(
      DashboardOverview,
      { ...props, permissions: ["UI:dashboard", permission] },
      options,
    );

    assert.match(
      denied,
      /You do not have permission to view overview statistics/,
    );
    assert.doesNotMatch(denied, /Inquiry statistics|Jamie Nguyen/);
  }
});
