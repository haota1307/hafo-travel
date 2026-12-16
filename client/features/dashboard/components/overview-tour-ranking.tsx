"use client";

import { useState } from "react";
import Image from "next/image";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { cn, vndFormatOptions } from "@/lib/utils";
import { Link } from "@/i18n/navigation";
import { useDashboardLayout } from "./dashboard-layout-context";
import { inOverviewRange, type OverviewRange } from "../overview-period";
import { getOverviewOrderMetrics } from "../overview-orders";
import type { OverviewRankingCriterion } from "../overview-permissions";
import { getOverviewRevenueMetrics } from "../overview-revenue";
import type { OverviewSampleData } from "../overview-data";
import { OverviewSampleBadge } from "./overview-kpi";

export function OverviewTourRanking({
  data,
  range,
  criteria,
  bookingData,
}: {
  data: OverviewSampleData;
  range: OverviewRange;
  criteria: readonly OverviewRankingCriterion[];
  bookingData?: Pick<OverviewSampleData, "orders" | "tours">;
}) {
  const t = useTranslations("dashboard.overview");
  const format = useFormatter();
  const locale = useLocale() === "vi" ? "vi" : "en";
  const [selection, setSelection] = useState(criteria[0]);
  const criterion = criteria.includes(selection) ? selection : criteria[0];
  const { destinations } = useDashboardLayout();

  if (!criterion) {
    return null;
  }

  const source =
    criterion === "confirmedOrders" && bookingData ? bookingData : data;
  const rows = source.tours
    .flatMap((tour) => {
      if (criterion === "rankingInquiries") {
        const count = data.inquiries.filter(
          (inquiry) =>
            inquiry.tourId === tour.id &&
            inOverviewRange(inquiry.createdAt, range),
        ).length;

        return count ? [{ ...tour, value: count }] : [];
      }

      const orders = source.orders.filter((order) => order.tourId === tour.id);

      if (criterion === "confirmedOrders") {
        const { statuses } = getOverviewOrderMetrics(orders, range);

        return statuses.confirmed
          ? [{ ...tour, value: statuses.confirmed }]
          : [];
      }

      const orderIds = new Set(orders.map((order) => order.id));
      const { transactionCount, netRevenue } = getOverviewRevenueMetrics(
        data.transactions.filter((transaction) =>
          orderIds.has(transaction.orderId),
        ),
        range,
      );

      return transactionCount ? [{ ...tour, value: netRevenue }] : [];
    })
    .sort((first, second) => second.value - first.value)
    .slice(0, 5);
  const min = Math.min(0, rows.at(-1)?.value ?? 0);
  const max = Math.max(0, rows[0]?.value ?? 0);
  const scale = max - min || 1;

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className="text-base font-semibold tracking-tight">
            {t("tourRanking")}
          </h2>
          {(criterion !== "confirmedOrders" || !bookingData) && (
            <OverviewSampleBadge />
          )}
        </div>
        {criteria.length > 1 ? (
          <NativeSelect
            aria-label={t("rankingCriterion")}
            value={criterion}
            onChange={(event) => {
              const value = criteria.find(
                (option) => option === event.currentTarget.value,
              );

              if (value) {
                setSelection(value);
              }
            }}
            className="max-w-full"
          >
            {criteria.map((option) => (
              <NativeSelectOption key={option} value={option}>
                {t(option)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <span className="text-sm text-muted-foreground">{t(criterion)}</span>
        )}
      </CardHeader>
      <CardContent aria-live="polite">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("emptyPeriod")}
          </p>
        ) : (
          <ol role="list" className="grid gap-3">
            {rows.map((tour) => (
              <li key={tour.id} className="flex items-center gap-3">
                {tour.image && (
                  <Image
                    src={tour.image}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 shrink-0 rounded-lg object-cover"
                  />
                )}
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="min-w-0 font-medium wrap-break-word">
                      {criterion === "confirmedOrders" &&
                      bookingData &&
                      destinations.includes("tours") ? (
                        <Link href={`/dashboard/tours/${tour.id}`}>
                          {tour.title[locale]}
                        </Link>
                      ) : (
                        tour.title[locale]
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {format.number(
                        tour.value,
                        criterion === "revenue" ? vndFormatOptions : undefined,
                      )}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="relative h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={cn(
                        "absolute inset-y-0 rounded-full",
                        tour.value < 0 ? "bg-destructive" : "bg-primary",
                      )}
                      style={{
                        insetInlineStart: `${((Math.min(0, tour.value) - min) / scale) * 100}%`,
                        width: `${(Math.abs(tour.value) / scale) * 100}%`,
                      }}
                    />
                    {min < 0 && max > 0 && (
                      <div
                        className="absolute inset-y-0 w-px bg-muted-foreground/60"
                        style={{ insetInlineStart: `${(-min / scale) * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
