"use client";

import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import type { ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Line, LineChart } from "recharts";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Link } from "@/i18n/navigation";
import { cn, vndFormatOptions } from "@/lib/utils";

const chartConfig = {
  value: { color: "var(--primary)" },
} satisfies ChartConfig;

export function OverviewSampleBadge() {
  const t = useTranslations("dashboard.overview");

  return (
    <Badge
      variant="outline"
      className="bg-muted/40 font-normal text-muted-foreground"
    >
      {t("sampleData")}
    </Badge>
  );
}

export function OverviewKpi({
  label,
  icon: Icon,
  value,
  previous,
  trend,
  href,
  linkLabel,
  currency = false,
  empty = false,
  children,
  sample = true,
}: {
  label: string;
  icon: LucideIcon;
  value: number;
  previous: number;
  trend: readonly number[];
  href?: string;
  linkLabel: string;
  currency?: boolean;
  empty?: boolean;
  children?: ReactNode;
  sample?: boolean;
}) {
  const t = useTranslations("dashboard.overview");
  const format = useFormatter();
  const difference = value - previous;
  const direction = Math.sign(difference);
  const comparison =
    previous === 0 && value !== 0
      ? t("newValue")
      : currency && previous < 0
        ? format.number(difference, {
            ...vndFormatOptions,
            signDisplay: "exceptZero",
          })
        : format.number(previous === 0 ? 0 : difference / previous, {
            style: "percent",
            maximumFractionDigits: 1,
            signDisplay: "exceptZero",
          });

  return (
    <Card
      className={cn(
        "group/kpi relative min-w-0",
        href &&
          "transition-colors hover:ring-primary/40 focus-within:ring-primary",
      )}
    >
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between gap-1">
          <span className="rounded-lg bg-primary/10 p-2 text-primary">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {sample && <OverviewSampleBadge />}
        </div>
        <div>
          <h2 className="text-sm leading-snug font-medium text-muted-foreground">
            {href ? (
              <LabeledTooltip label={linkLabel}>
                <Link
                  href={href}
                  aria-label={`${label}. ${linkLabel}`}
                  className="inline-flex items-center gap-1.5 after:absolute after:inset-0 group-hover/kpi:text-primary focus-visible:text-primary"
                >
                  {label}
                  <ArrowRight
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                </Link>
              </LabeledTooltip>
            ) : (
              label
            )}
          </h2>
          <p className="mt-1 text-[clamp(1.125rem,2.1vw,1.625rem)] leading-tight font-semibold tracking-tight break-words tabular-nums">
            {format.number(value, currency ? vndFormatOptions : undefined)}
          </p>
        </div>
        {empty && (
          <p className="text-xs text-muted-foreground">{t("emptyPeriod")}</p>
        )}
        {children}
        <div className="mt-auto flex min-h-8 flex-wrap items-center justify-between gap-1">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums",
              direction > 0 &&
                "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
              direction < 0 && "bg-destructive/10 text-destructive",
              direction === 0 && "bg-muted text-muted-foreground",
            )}
          >
            <span className="sr-only">{t("comparedToPrevious")}</span>
            {direction > 0 && (
              <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
            )}
            {direction < 0 && (
              <ArrowDownRight className="size-3 shrink-0" aria-hidden="true" />
            )}
            {comparison}
          </span>
          {trend.length > 0 && (
            <ChartContainer
              config={chartConfig}
              className="ml-auto h-8 w-20 shrink-0"
              initialDimension={{ width: 80, height: 32 }}
              aria-hidden="true"
            >
              <LineChart
                accessibilityLayer={false}
                data={trend.map((value) => ({ value }))}
                margin={{ top: 3, right: 3, bottom: 3, left: 3 }}
              >
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--color-value)"
                  strokeWidth={1.75}
                  dot={trend.length === 1}
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
