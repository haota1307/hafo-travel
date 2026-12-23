import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { getOverviewPeriods } =
  await import("../features/dashboard/overview-period.ts");

const today = "2029-01-31T09:15:00+07:00";
const reader = { actorId: "cashier", roleId: "finance" };
const permissions = ["UI:dashboard/transactions", "payment.read"];
const key = [
  "overview",
  "payments",
  reader,
  getOverviewPeriods(Date.parse(today), { preset: "thisMonth" }),
];
const empty = {
  collectedAmount: 0,
  refundedAmount: 0,
  netAmount: 0,
  buckets: [],
};
const previous = {
  collectedAmount: 8_000_000,
  refundedAmount: 0,
  netAmount: 8_000_000,
  buckets: [
    { start: Date.parse("2028-12-31T00:00:00+07:00"), amount: 8_000_000 },
  ],
};
const current = {
  collectedAmount: 10_000_000,
  refundedAmount: 2_000_000,
  netAmount: 8_000_000,
  buckets: [
    { start: Date.parse("2029-01-01T00:00:00+07:00"), amount: 8_000_000 },
  ],
};

function render(queryClient, locale, grants = permissions) {
  return renderOverview(
    DashboardOverview,
    {
      paymentReader: reader,
      inquiryReader: null,
      departureReader: null,
      retreatLabels: {},
      today,
      permissions: grants,
    },
    { locale, queryClient, destinations: ["overview", "payments"] },
  );
}

test("net revenue drives the card and comparison while collected and refunded amounts remain visible", () => {
  const client = new QueryClient();
  client.setQueryData(key, { current, previous });

  const vi = render(client, "vi");
  const en = render(client, "en");

  assert.match(
    vi,
    /Thực thu.*>8\.000\.000\sVND<.*Đã thu.*>10\.000\.000\sVND<.*Đã hoàn.*>2\.000\.000\sVND</s,
  );
  assert.match(vi, />0%/);
  assert.doesNotMatch(vi, /Dữ liệu mẫu/);
  assert.match(
    en,
    /Net revenue.*>VND\s8,000,000<.*Collected.*>VND\s10,000,000<.*Refunded.*>VND\s2,000,000</s,
  );
  assert.match(en, /Current period.*Previous period/s);
  assert.match(en, /href="\/en\/dashboard\/transactions"/);
  assert.doesNotMatch(en, /Sample data/);

  for (const grant of permissions) {
    assert.doesNotMatch(
      render(client, "en", [grant]),
      /VND|Net revenue|Collected|Refunded|Business trends/,
    );
  }
});

test("refund-only periods render signed revenue and compare to the previous period", () => {
  const client = new QueryClient();
  const refunded = {
    collectedAmount: 0,
    refundedAmount: 8_000_000,
    netAmount: -8_000_000,
    buckets: [{ start: key[3].current.start, amount: -8_000_000 }],
  };

  client.setQueryData(key, { current: refunded, previous: empty });
  const html = render(client, "en");

  assert.match(
    html,
    /Net revenue.*>-VND\s8,000,000<.*Collected.*>VND\s0<.*Refunded.*>VND\s8,000,000</s,
  );
  assert.match(html, /Current period.*Previous period/s);
  assert.doesNotMatch(html, /No data in this period/);

  client.setQueryData(key, { current: empty, previous: refunded });
  assert.match(render(client, "en"), />\+VND\s8,000,000</);
});

test("revenue ranking requires tour and payment grants and keeps empty and failed results separate", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryOnMount: false } },
  });
  const grants = [...permissions, "UI:dashboard/tours", "tour.get_all"];
  const rankingKey = ["overview", "tour-revenue", reader, "vi", key[3].current];

  client.setQueryData(key, { current, previous });
  client.setQueryData(rankingKey, [
    { id: "trip", title: "Tour Mộc Châu", image: "", amount: 9_500_000 },
    { id: "other-trip", title: "Tour Hạ Long", image: "", amount: -4_750_000 },
  ]);

  const html = render(client, "vi", grants);

  assert.match(
    html,
    /Top 5 hành trình.*Thực thu.*Tour Mộc Châu.*9\.500\.000\sVND.*Tour Hạ Long.*-4\.750\.000\sVND.*width:50%/s,
  );
  assert.doesNotMatch(html, /Dữ liệu mẫu/);

  for (const missing of grants) {
    assert.doesNotMatch(
      render(
        client,
        "vi",
        grants.filter((grant) => grant !== missing),
      ),
      /Top 5 hành trình|Tour Mộc Châu|9\.500\.000/,
    );
  }

  client.setQueryData(rankingKey, []);
  assert.match(
    render(client, "vi", grants),
    /Top 5 hành trình.*Không có dữ liệu trong kỳ/s,
  );

  await assert.rejects(
    client.fetchQuery({
      queryKey: rankingKey,
      queryFn: () => Promise.reject(new Error("unavailable")),
      retry: false,
    }),
  );

  const failed = render(client, "vi", grants);

  assert.match(
    failed,
    /Top 5 hành trình.*Không thể tải thống kê thực thu.*Thử tải lại thống kê thực thu/s,
  );
  assert.doesNotMatch(failed, /Dữ liệu mẫu|Tour Mộc Châu/);
});

test("an empty period shows zero, while a failed request offers retry without displaying amounts", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryOnMount: false } },
  });
  client.setQueryData(key, { current: empty, previous: empty });

  const html = render(client, "en");

  assert.match(html, /Net revenue.*>VND\s0</s);
  assert.match(html, /No data in this period/);
  assert.doesNotMatch(html, /href="\/en\/dashboard\/transactions"|Sample data/);

  client.setQueryData(key, { current, previous: empty });
  assert.match(render(client, "en"), />New</);

  await assert.rejects(
    client.fetchQuery({
      queryKey: key,
      queryFn: () => Promise.reject(new Error("unavailable")),
      retry: false,
    }),
  );

  const failed = render(client, "vi");

  assert.match(failed, /Không thể tải thống kê thực thu/);
  assert.match(failed, /Thử tải lại thống kê thực thu/);
  assert.doesNotMatch(failed, /Dữ liệu mẫu|VND|Đã thu/);
});
