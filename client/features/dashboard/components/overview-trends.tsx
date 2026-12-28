"use client";

import { useId, useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, vndFormatOptions } from "@/lib/utils";
import {
  vietnamTimeZone,
  type OverviewPeriods,
  type OverviewRange,
} from "../overview-period";
import { OverviewSampleBadge } from "./overview-kpi";

const trendMetrics = ["revenue", "orders", "guests"] as const;

const trendPeriods = ["current", "previous"] as const;

const chartConfig = {
  current: { color: "var(--primary)" },
  previous: { color: "var(--muted-foreground)" },
} satisfies ChartConfig;

const axisDateOptions = {
  hour: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  day: { day: "numeric", month: "numeric" },
  month: { month: "short", year: "2-digit" },
} as const;

type TrendMetric = (typeof trendMetrics)[number];

type TrendMetricData = {
  current: number[];
  previous: number[];
  hasData: boolean;
};

type TrendBuckets = Record<(typeof trendPeriods)[number], OverviewRange[]>;

export function OverviewTrends({
  trends,
  granularity,
  buckets,
  sampleBookings = true,
}: {
  trends: Record<TrendMetric, TrendMetricData | null>;
  granularity: OverviewPeriods["granularity"];
  buckets: TrendBuckets;
  sampleBookings?: boolean;
}) {
  const t = useTranslations("dashboard.overview");
  const titleId = useId();
  const [selectedMetric, setSelectedMetric] = useState<TrendMetric>();
  const metrics = trendMetrics.filter((metric) => trends[metric]);
  const activeMetric =
    metrics.find((metric) => metric === selectedMetric) ?? metrics[0] ?? null;

  return (
    <Card role="region" aria-labelledby={titleId} className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <CardTitle>
          <h2 id={titleId}>{t("businessTrends")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs
          value={activeMetric}
          onValueChange={(value) => {
            const metric = metrics.find((item) => item === value);

            if (metric) {
              setSelectedMetric(metric);
            }
          }}
        >
          <TabsList
            aria-labelledby={titleId}
            className="max-w-full flex-wrap group-data-horizontal/tabs:h-auto"
          >
            {metrics.map((metric) => (
              <TabsTrigger
                key={metric}
                value={metric}
                className="min-h-7 px-2 text-xs sm:px-3 sm:text-sm"
              >
                {t(metric)}
              </TabsTrigger>
            ))}
          </TabsList>
          {metrics.map((metric) => {
            const trend = trends[metric];

            return (
              <TabsContent key={metric} value={metric}>
                {metric !== "revenue" && sampleBookings && (
                  <div className="mb-3">
                    <OverviewSampleBadge />
                  </div>
                )}
                {trend?.hasData ? (
                  <TrendChart
                    key={`${granularity}-${buckets.current[0]?.start}-${buckets.current.at(-1)?.end}-${buckets.previous[0]?.start}`}
                    metric={metric}
                    trend={trend}
                    buckets={buckets}
                    granularity={granularity}
                  />
                ) : (
                  <div className="grid min-h-44 place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted/20 p-4 text-center text-sm text-muted-foreground">
                    <ChartNoAxesCombined
                      className="size-5"
                      aria-hidden="true"
                    />
                    <p>{t("emptyPeriod")}</p>
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function TrendChart({
  metric,
  trend,
  buckets,
  granularity,
}: {
  metric: TrendMetric;
  trend: TrendMetricData;
  buckets: TrendBuckets;
  granularity: OverviewPeriods["granularity"];
}) {
  const t = useTranslations("dashboard.overview");
  const format = useFormatter();
  const gradientId = `trend-${useId()}`;
  const [touchTooltip, setTouchTooltip] = useState(false);
  const currency = metric === "revenue";
  const labels = { current: t("currentPeriod"), previous: t("previousPeriod") };
  const dateOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: vietnamTimeZone,
  } as const;
  const markers = {
    current: "border-current text-primary",
    previous: "border-dashed border-current text-muted-foreground",
  };
  const data = Array.from(
    { length: Math.max(trend.current.length, trend.previous.length) },
    (_, index) => ({
      index,
      current: trend.current[index] ?? null,
      previous: trend.previous[index] ?? null,
    }),
  );

  function formatAxisDate(index: number) {
    const bucket = buckets.current[index] ?? buckets.previous[index];

    if (!bucket) {
      return "";
    }

    return format.dateTime(new Date(bucket.start), {
      ...axisDateOptions[granularity],
      timeZone: vietnamTimeZone,
    });
  }

  function formatBucketDate(bucket: OverviewRange) {
    const start = new Date(bucket.start);

    if (granularity === "hour") {
      return format.dateTime(start, {
        ...dateOptions,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      });
    }
    if (granularity === "month") {
      return format.dateTimeRange(start, new Date(bucket.end - 1), dateOptions);
    }

    return format.dateTime(start, dateOptions);
  }

  function formatValue(value: number) {
    if (currency) {
      return format.number(value, vndFormatOptions);
    }

    return t(metric === "orders" ? "orderCount" : "guestCount", {
      count: value,
    });
  }

  return (
    <div className="grid gap-2.5 pt-1">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {trendPeriods.map((period) => (
          <li key={period} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("w-4 border-t-2", markers[period])}
            />
            {labels[period]}
          </li>
        ))}
      </ul>
      <ChartContainer
        config={chartConfig}
        className="aspect-auto h-52 w-full touch-pan-y sm:h-60 [&_.recharts-cartesian-axis-tick-value]:fill-muted-foreground"
        initialDimension={{ width: 320, height: 224 }}
        onPointerDownCapture={(event) =>
          setTouchTooltip(event.pointerType === "touch")
        }
        onPointerMoveCapture={(event) =>
          setTouchTooltip(event.pointerType === "touch")
        }
      >
        <ComposedChart
          data={data}
          aria-label={t(metric)}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor="var(--color-current)"
                stopOpacity={0.26}
              />
              <stop
                offset="95%"
                stopColor="var(--color-current)"
                stopOpacity={0.025}
              />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="index"
            axisLine={false}
            tickLine={false}
            minTickGap={16}
            interval="preserveStartEnd"
            tickMargin={8}
            padding={{ left: 6, right: 6 }}
            tickFormatter={formatAxisDate}
          />
          <YAxis
            width="auto"
            axisLine={false}
            tickLine={false}
            domain={["auto", "auto"]}
            tickCount={5}
            tickMargin={8}
            allowDecimals={currency}
            tickFormatter={(value: number) =>
              format.number(value, {
                ...(currency
                  ? { ...vndFormatOptions, currencyDisplay: "narrowSymbol" }
                  : {}),
                notation: "compact",
                maximumFractionDigits: 1,
              })
            }
          />
          <ChartTooltip
            trigger={touchTooltip ? "click" : "hover"}
            isAnimationActive={false}
            cursor={{
              stroke: "var(--color-previous)",
              strokeOpacity: 0.6,
              strokeDasharray: "3 4",
            }}
            content={({ active, activeIndex }) => {
              const point = data[Number(activeIndex)];

              if (!active || !point) {
                return null;
              }

              return (
                <dl
                  role="status"
                  className="grid min-w-36 max-w-64 gap-2 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-md"
                >
                  {trendPeriods.map((period) => {
                    const bucket = buckets[period][point.index];
                    const value = point[period];

                    return (
                      <div key={period} className="grid gap-0.5">
                        <dt className="flex items-center gap-1.5 text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={cn("w-3 border-t-2", markers[period])}
                          />
                          {labels[period]}
                        </dt>
                        <dd className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                          {bucket && <span>{formatBucketDate(bucket)}</span>}
                          <strong className="font-semibold tabular-nums">
                            {value === null ? "—" : formatValue(value)}
                          </strong>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              );
            }}
          />
          <Area
            dataKey="current"
            name={labels.current}
            type="monotone"
            stroke="var(--color-current)"
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            dot={trend.current.length === 1}
            isAnimationActive={false}
          />
          <Line
            dataKey="previous"
            name={labels.previous}
            type="monotone"
            stroke="var(--color-previous)"
            strokeWidth={1.5}
            strokeDasharray="3 5"
            strokeLinecap="round"
            dot={trend.previous.length === 1}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}
