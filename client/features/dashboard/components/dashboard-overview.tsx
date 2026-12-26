"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { PageHeading } from "@/components/shared/page-heading";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import {
  useBookingOccupancy,
  useBookingOverview,
} from "../booking-overview.queries";
import type { DepartureReader } from "@/features/departures/departures.queries";
import type { InquiryReader } from "@/features/inquiries/inquiries.queries";
import type { PaymentReader } from "@/features/payments/payments.queries";
import {
  useCustomerOverview,
  type CustomerOverviewReader,
} from "../customer-overview.queries";
import { usePaymentOverview } from "../payment-overview.queries";
import { DashboardBusiness } from "./dashboard-business";
import { DashboardOperations } from "./dashboard-operations";
import { OverviewOccupancy } from "./overview-occupancy";
import { OverviewPeriodFilter } from "./overview-period-filter";
import {
  getOverviewPeriods,
  getVietnamDayStart,
  type OverviewSelection,
} from "../overview-period";
import { getOverviewPermissions } from "../overview-permissions";
import { getOverviewSampleData } from "../overview-sample-data";

export function DashboardOverview({
  paymentReader = null,
  bookingReader = null,
  customerReader = null,
  inquiryReader,
  departureReader,
  departureOperationReader = null,
  retreatLabels,
  today,
  permissions,
}: {
  paymentReader?: PaymentReader | null;
  bookingReader?: BookingReader | null;
  customerReader?: CustomerOverviewReader | null;
  inquiryReader: InquiryReader | null;
  departureReader: DepartureReader | null;
  departureOperationReader?: DepartureReader | null;
  retreatLabels: Record<string, string>;
  today: string;
  permissions: readonly string[];
}) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const [selection, setSelection] = useState<OverviewSelection>({
    preset: "thisMonth",
  });
  const now = Date.parse(today);
  const day = getVietnamDayStart(now);
  const view = getOverviewPermissions(permissions);
  const showBusiness =
    view.payments || view.bookings || view.customers || view.inquiries;
  const operationReader = view.departureOperations
    ? departureOperationReader
    : null;
  const hasOperations = inquiryReader || departureReader || operationReader;
  const periods = getOverviewPeriods(now, selection);
  const payments = usePaymentOverview(
    view.payments ? paymentReader : null,
    periods,
  );
  const bookings = useBookingOverview(
    view.bookings ? bookingReader : null,
    locale,
    periods,
  );
  const customers = useCustomerOverview(
    view.customers ? customerReader : null,
    periods,
  );
  const canViewOccupancy = view.bookings && view.departures;
  const occupancy = useBookingOccupancy(
    canViewOccupancy ? bookingReader : null,
    canViewOccupancy ? departureReader : null,
    locale,
    periods,
  );
  const data = useMemo(
    () => (showBusiness ? getOverviewSampleData(day) : null),
    [day, showBusiness],
  );

  return (
    <>
      <PageHeading
        title={t("nav.overview")}
        description={t("descriptions.overview")}
        action={
          data && (
            <OverviewPeriodFilter
              selection={selection}
              periods={periods}
              onChange={setSelection}
            />
          )
        }
      />
      {view.payments && !payments.isSuccess && (
        <Card size="sm">
          <CardContent aria-live="polite" className="grid gap-3">
            <h2 className="font-medium">{t("overview.revenue")}</h2>
            {payments.isError ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("overview.paymentLoadError")}
                </p>
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => void payments.refetch()}
                >
                  {t("overview.retryPayments")}
                </Button>
              </>
            ) : (
              <Skeleton
                className="h-24 w-full"
                aria-label={t("overview.loadingPayments")}
              />
            )}
          </CardContent>
        </Card>
      )}
      {view.bookings && !bookings.isSuccess && (
        <Card size="sm">
          <CardContent aria-live="polite" className="grid gap-3">
            <h2 className="font-medium">{t("overview.orders")}</h2>
            {bookings.isError ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("overview.bookingLoadError")}
                </p>
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => void bookings.refetch()}
                >
                  {t("overview.retryBookings")}
                </Button>
              </>
            ) : (
              <Skeleton
                className="h-24 w-full"
                aria-label={t("overview.loadingBookings")}
              />
            )}
          </CardContent>
        </Card>
      )}
      {view.customers && !customers.isSuccess && (
        <Card size="sm">
          <CardContent aria-live="polite" className="grid gap-3">
            <h2 className="font-medium">{t("overview.newCustomers")}</h2>
            {customers.isError ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("overview.customerLoadError")}
                </p>
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => void customers.refetch()}
                >
                  {t("overview.retryCustomers")}
                </Button>
              </>
            ) : (
              <Skeleton
                className="h-24 w-full"
                aria-label={t("overview.loadingCustomers")}
              />
            )}
          </CardContent>
        </Card>
      )}
      {data ? (
        <DashboardBusiness
          periods={periods}
          paymentReader={view.payments && view.tours ? paymentReader : null}
          data={data}
          permissions={{
            ...view,
            bookings: view.bookings && bookings.isSuccess,
          }}
          paymentData={
            view.payments && payments.isSuccess ? payments.data : undefined
          }
          bookingData={
            bookings.isSuccess ? bookings.data : { orders: [], tours: [] }
          }
          customerData={customers.isSuccess ? customers.data : undefined}
        />
      ) : (
        !hasOperations && (
          <Card size="sm">
            <CardContent className="text-muted-foreground">
              {t("overview.noStatisticsPermission")}
            </CardContent>
          </Card>
        )
      )}
      {canViewOccupancy &&
        (occupancy.isSuccess ? (
          <OverviewOccupancy
            departures={occupancy.data.departures}
            periods={periods}
          />
        ) : (
          <Card size="sm">
            <CardContent aria-live="polite" className="grid gap-3">
              <h2 className="font-medium">{t("overview.occupancy")}</h2>
              {occupancy.isError ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    {t("overview.occupancyLoadError")}
                  </p>
                  <Button
                    variant="outline"
                    className="justify-self-start"
                    onClick={() => void occupancy.refetch()}
                  >
                    {t("overview.retryOccupancy")}
                  </Button>
                </>
              ) : (
                <Skeleton
                  className="h-24 w-full"
                  aria-label={t("overview.loadingOccupancy")}
                />
              )}
            </CardContent>
          </Card>
        ))}
      <DashboardOperations
        inquiryReader={inquiryReader}
        departureReader={departureReader}
        departureOperationReader={operationReader}
        retreatLabels={retreatLabels}
        canReadBookings={view.bookings}
      />
    </>
  );
}
