"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { PageHeading } from "@/components/shared/page-heading";
import { Card, CardContent } from "@/components/ui/card";
import type { DepartureReader } from "@/features/departures/departures.queries";
import type { InquiryReader } from "@/features/inquiries/inquiries.queries";
import { DashboardBusiness } from "./dashboard-business";
import { DashboardOperations } from "./dashboard-operations";
import { OverviewPeriodFilter } from "./overview-period-filter";
import {
  getOverviewPeriods,
  getVietnamDayStart,
  type OverviewSelection,
} from "../overview-period";
import { getOverviewPermissions } from "../overview-permissions";
import { getOverviewSampleData } from "../overview-sample-data";

export function DashboardOverview({
  inquiryReader,
  departureReader,
  retreatLabels,
  today,
  permissions,
}: {
  inquiryReader: InquiryReader | null;
  departureReader: DepartureReader | null;
  retreatLabels: Record<string, string>;
  today: string;
  permissions: readonly string[];
}) {
  const t = useTranslations("dashboard");
  const [selection, setSelection] = useState<OverviewSelection>({
    preset: "thisMonth",
  });
  const now = Date.parse(today);
  const day = getVietnamDayStart(now);
  const view = getOverviewPermissions(permissions);
  const showBusiness =
    view.payments || view.bookings || view.customers || view.inquiries;
  const hasOperations = inquiryReader || departureReader;
  const periods = getOverviewPeriods(now, selection);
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
      {data ? (
        <DashboardBusiness periods={periods} data={data} permissions={view} />
      ) : (
        !hasOperations && (
          <Card size="sm">
            <CardContent className="text-muted-foreground">
              {t("overview.noStatisticsPermission")}
            </CardContent>
          </Card>
        )
      )}
      <DashboardOperations
        inquiryReader={inquiryReader}
        departureReader={departureReader}
        retreatLabels={retreatLabels}
        canReadBookings={view.bookings}
      />
    </>
  );
}
