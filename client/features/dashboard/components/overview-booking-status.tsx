"use client";

import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { useId } from "react";
import { ArrowUpRight, ChartPie } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Pie, PieChart } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { OverviewOrderStatus } from "../overview-data";
import { dashboardPath } from "../sections";
import { useDashboardLayout } from "./dashboard-layout-context";
import { DashboardStatusBadge } from "./dashboard-status-badge";
import { OverviewSampleBadge } from "./overview-kpi";

const chartConfig = {
  confirmed: { color: "var(--overview-status-success)" },
  pending: { color: "var(--overview-status-warning)" },
  cancelled: { color: "var(--overview-status-error)" },
} satisfies Record<OverviewOrderStatus, ChartConfig[string]>;

const statuses = ["confirmed", "pending", "cancelled"] as const;
const legendRow =
  "grid grid-cols-[minmax(0,1fr)_auto_minmax(2.75rem,auto)_1rem] items-center gap-1.5 rounded-lg px-2 py-2 sm:gap-2.5";

export function OverviewBookingStatus({
  total,
  counts,
  sample = true,
}: {
  total: number;
  counts: Record<OverviewOrderStatus, number>;
  sample?: boolean;
}) {
  const titleId = useId();
  const t = useTranslations("dashboard.overview");
  const statusLabel = useTranslations("dashboard.statuses");
  const format = useFormatter();
  const { destinations } = useDashboardLayout();
  const canOpenBookings = destinations.includes("bookings");
  const slices = statuses
    .filter((status) => counts[status] > 0)
    .map((status) => ({
      status,
      count: counts[status],
      fill: `var(--color-${status})`,
    }));

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="@container min-w-0"
    >
      <CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <CardTitle>
          <h2 id={titleId}>{t("bookingStatus")}</h2>
        </CardTitle>
        {sample && <OverviewSampleBadge />}
      </CardHeader>
      {total === 0 ? (
        <CardContent className="flex flex-1">
          <div className="grid min-h-44 w-full place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted/20 p-4 text-center text-sm text-muted-foreground">
            <ChartPie className="size-5" aria-hidden="true" />
            <p>{t("emptyPeriod")}</p>
          </div>
        </CardContent>
      ) : (
        <CardContent className="grid flex-1 items-center gap-4 @min-[32rem]:grid-cols-[11rem_minmax(0,1fr)] @min-[32rem]:gap-6">
          <div className="relative mx-auto w-full max-w-44">
            <ChartContainer
              config={chartConfig}
              className="aspect-square w-full"
              initialDimension={{ width: 176, height: 176 }}
              aria-hidden="true"
            >
              <PieChart
                accessibilityLayer={false}
                margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
              >
                <Pie
                  data={slices}
                  dataKey="count"
                  nameKey="status"
                  innerRadius="70%"
                  outerRadius="96%"
                  startAngle={90}
                  endAngle={-270}
                  cornerRadius={4}
                  paddingAngle={slices.length > 1 ? 3 : 0}
                  stroke="none"
                  isAnimationActive={false}
                />
              </PieChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <strong className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">
                {format.number(total)}
              </strong>
              <span className="text-xs text-muted-foreground">
                {t("totalOrders")}
              </span>
            </div>
          </div>
          <ul className="grid w-full gap-1">
            {statuses.map((status) => {
              const count = counts[status];
              const canOpen = canOpenBookings && count > 0;
              const linkLabel = t("openBookingsByStatus", {
                status: statusLabel(status),
              });
              const values = (
                <>
                  <span className="min-w-0">
                    <DashboardStatusBadge status={status} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">
                    {format.number(count)}
                  </span>
                  <span className="text-right text-xs text-muted-foreground tabular-nums">
                    {format.number(count / total, {
                      style: "percent",
                      maximumFractionDigits: 1,
                    })}
                  </span>
                </>
              );

              return (
                <li key={status}>
                  {canOpen ? (
                    <LabeledTooltip label={linkLabel}>
                      <Link
                        href={`${dashboardPath("bookings")}?status=${status}`}
                        className={cn(
                          legendRow,
                          "group/legend transition-colors hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring",
                        )}
                      >
                        {values}
                        <span className="sr-only">{linkLabel}</span>
                        <ArrowUpRight
                          className="size-3.5 justify-self-end text-muted-foreground group-hover/legend:text-primary group-focus-visible/legend:text-primary"
                          aria-hidden="true"
                        />
                      </Link>
                    </LabeledTooltip>
                  ) : (
                    <div className={legendRow}>{values}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
