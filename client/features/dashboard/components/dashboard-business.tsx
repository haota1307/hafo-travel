"use client";

import {
  Banknote,
  NotebookTabs,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { cn, vndFormatOptions } from "@/lib/utils";
import { OverviewBookingStatus } from "./overview-booking-status";
import { OverviewInquiryStats } from "./overview-inquiry-stats";
import { OverviewKpi } from "./overview-kpi";
import { OverviewTourRanking } from "./overview-tour-ranking";
import { OverviewTrends } from "./overview-trends";
import { dashboardPath } from "../sections";
import {
  getOverviewBuckets,
  inOverviewRange,
  type OverviewPeriods,
  type OverviewRange,
} from "../overview-period";
import {
  getOverviewRankingCriteria,
  type OverviewPermissions,
} from "../overview-permissions";
import type { OverviewSampleData } from "../overview-data";
import { getOverviewOrderMetrics } from "../overview-orders";
import type { PaymentOverview } from "../payment-overview.api";
import type { PaymentReader } from "@/features/payments/payments.queries";

export function DashboardBusiness({
  periods,
  data,
  permissions,
  bookingData,
  paymentData,
  paymentReader = null,
}: {
  periods: OverviewPeriods;
  data: OverviewSampleData;
  permissions: OverviewPermissions;
  paymentData?: { current: PaymentOverview; previous: PaymentOverview };
  paymentReader?: PaymentReader | null;
  bookingData?: Pick<OverviewSampleData, "orders" | "tours">;
}) {
  const t = useTranslations("dashboard.overview");
  const format = useFormatter();
  const bookingOrders = bookingData?.orders ?? data.orders;

  const buckets = getOverviewBuckets(periods);
  const rankingCriteria = getOverviewRankingCriteria(permissions);
  const bookings = permissions.bookings
    ? {
        current: getOverviewOrderMetrics(bookingOrders, periods.current),
        previous: getOverviewOrderMetrics(bookingOrders, periods.previous),
        currentTrend: buckets.current.map((bucket) =>
          getOverviewOrderMetrics(bookingOrders, bucket),
        ),
        previousTrend: buckets.previous.map((bucket) =>
          getOverviewOrderMetrics(bookingOrders, bucket),
        ),
      }
    : null;
  const revenue = permissions.payments ? paymentData : undefined;
  const customers = permissions.customers
    ? {
        current: countCustomers(periods.current),
        previous: countCustomers(periods.previous),
        trend: buckets.current.map(countCustomers),
      }
    : null;
  const kpiCount = (revenue ? 1 : 0) + (bookings ? 2 : 0) + (customers ? 1 : 0);

  const orderTrend = bookings && {
    current: bookings.currentTrend.map((bucket) => bucket.orderCount),
    previous: bookings.previousTrend.map((bucket) => bucket.orderCount),
    hasData:
      bookings.current.orderCount > 0 || bookings.previous.orderCount > 0,
  };
  const guestTrend = bookings && {
    current: bookings.currentTrend.map((bucket) => bucket.guestCount),
    previous: bookings.previousTrend.map((bucket) => bucket.guestCount),
    hasData:
      bookings.current.guestCount > 0 || bookings.previous.guestCount > 0,
  };
  const revenueTrend = revenue
    ? {
        current: paymentTrend(revenue.current, buckets.current),
        previous: paymentTrend(revenue.previous, buckets.previous),
        hasData:
          revenue.current.buckets.length > 0 ||
          revenue.previous.buckets.length > 0,
      }
    : null;

  function paymentTrend(payment: PaymentOverview, ranges: OverviewRange[]) {
    const amounts = new Map(
      payment.buckets.map(({ start, amount }) => [start, amount]),
    );

    return ranges.map(({ start }) => amounts.get(start) ?? 0);
  }

  function countCustomers(range: OverviewRange) {
    return data.customers.filter(({ createdAt }) =>
      inOverviewRange(createdAt, range),
    ).length;
  }

  return (
    <section
      aria-label={t("businessResults")}
      className="dashboard-overview-business grid gap-4"
    >
      {kpiCount > 0 && (
        <div
          className={cn(
            "grid gap-4",
            kpiCount > 1 && "min-[26.25rem]:grid-cols-2",
            kpiCount === 3 &&
              "min-[26.25rem]:max-lg:[&>:last-child]:col-span-full lg:grid-cols-3",
            kpiCount === 4 && "lg:grid-cols-4",
          )}
        >
          {revenue && revenueTrend && (
            <OverviewKpi
              label={t("revenue")}
              linkLabel={t("openPayments")}
              icon={Banknote}
              sample={false}
              value={revenue.current.netAmount}
              empty={revenue.current.buckets.length === 0}
              previous={revenue.previous.netAmount}
              trend={revenueTrend.current}
              href={
                revenue.current.collectedAmount
                  ? dashboardPath("transactions")
                  : undefined
              }
              currency
            >
              <dl className="grid gap-1 text-xs">
                <div className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-muted-foreground">
                    {t("collectedAmount")}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {format.number(
                      revenue.current.collectedAmount,
                      vndFormatOptions,
                    )}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-muted-foreground">
                    {t("refundedAmount")}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {format.number(
                      revenue.current.refundedAmount,
                      vndFormatOptions,
                    )}
                  </dd>
                </div>
              </dl>
            </OverviewKpi>
          )}
          {bookings && orderTrend && guestTrend && (
            <>
              <OverviewKpi
                label={t("orders")}
                linkLabel={t("openBookings")}
                icon={NotebookTabs}
                sample={!bookingData}
                value={bookings.current.orderCount}
                empty={!bookings.current.orderCount}
                previous={bookings.previous.orderCount}
                trend={orderTrend.current}
                href={
                  bookings.current.orderCount
                    ? dashboardPath("bookings")
                    : undefined
                }
              />
              <OverviewKpi
                label={t("guests")}
                linkLabel={t("openConfirmedBookings")}
                icon={UsersRound}
                sample={!bookingData}
                value={bookings.current.guestCount}
                empty={!bookings.current.guestCount}
                previous={bookings.previous.guestCount}
                trend={guestTrend.current}
                href={
                  bookings.current.statuses.confirmed
                    ? dashboardPath("bookings") + "?status=confirmed"
                    : undefined
                }
              />
            </>
          )}
          {customers && (
            <OverviewKpi
              label={t("newCustomers")}
              linkLabel={t("openCustomers")}
              icon={UserRoundPlus}
              value={customers.current}
              empty={!customers.current}
              previous={customers.previous}
              trend={customers.trend}
              href={customers.current ? dashboardPath("customers") : undefined}
            />
          )}
        </div>
      )}
      {(revenue || bookings) && (
        <div
          className={cn(
            "grid gap-4",
            bookings &&
              "@min-[880px]/content:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]",
          )}
        >
          <OverviewTrends
            granularity={periods.granularity}
            buckets={buckets}
            trends={{
              revenue: revenueTrend,
              orders: orderTrend,
              guests: guestTrend,
            }}
            sampleBookings={!bookingData}
          />
          {bookings && (
            <OverviewBookingStatus
              total={bookings.current.orderCount}
              counts={bookings.current.statuses}
              sample={!bookingData}
            />
          )}
        </div>
      )}
      {(rankingCriteria.length > 0 || permissions.inquiries) && (
        <div
          className={cn(
            "grid gap-4",
            rankingCriteria.length > 0 &&
              permissions.inquiries &&
              "@min-[760px]/content:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
          )}
        >
          {rankingCriteria.length > 0 && (
            <OverviewTourRanking
              data={data}
              range={periods.current}
              criteria={rankingCriteria}
              paymentReader={paymentReader}
              bookingData={bookingData}
            />
          )}
          {permissions.inquiries && (
            <OverviewInquiryStats
              inquiries={data.inquiries}
              range={periods.current}
            />
          )}
        </div>
      )}
    </section>
  );
}
