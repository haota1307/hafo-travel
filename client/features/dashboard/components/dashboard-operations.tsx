"use client";

import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Inbox,
  MapPin,
  UserRoundSearch,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { useDashboardLayout } from "./dashboard-layout-context";
import { DashboardStatusBadge } from "./dashboard-status-badge";
import { InquiryIdentity } from "./inquiry-identity";
import { OverviewSeatProgress } from "./overview-seat-progress";
import { departureOperationAlertPath } from "@/features/departure-operations/departure-operations.paths";
import { useDepartureOperationOverview } from "@/features/departure-operations/departure-operations.queries";
import {
  useGetInquiryOverview,
  type InquiryReader,
} from "@/features/inquiries/inquiries.queries";
import {
  useDepartures,
  type DepartureReader,
} from "@/features/departures/departures.queries";
import { dashboardPath } from "../sections";

function OverviewLink({
  href,
  className,
  children,
  actionOnly = false,
}: {
  href?: string;
  className?: string;
  children: ReactNode;
  actionOnly?: boolean;
}) {
  const { destinations } = useDashboardLayout();
  const path = href?.split("?")[0];

  if (href && destinations.some((page) => dashboardPath(page) === path)) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }

  return actionOnly ? null : <div className={className}>{children}</div>;
}

export function DashboardOperations({
  inquiryReader,
  departureReader,
  departureOperationReader = null,
  retreatLabels,
  canReadBookings = false,
}: {
  inquiryReader: InquiryReader | null;
  departureReader: DepartureReader | null;
  departureOperationReader?: DepartureReader | null;
  retreatLabels: Record<string, string>;
  canReadBookings?: boolean;
}) {
  const format = useFormatter();
  const locale = useLocale();
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const inquiries = useGetInquiryOverview(inquiryReader);
  const departures = useDepartures(departureReader, {
    locale,
    page: 1,
    limit: 4,
    status: "open",
    upcoming: true,
  });
  const departureAlerts = useDepartureOperationOverview(
    departureOperationReader,
  );

  if (!inquiryReader && !departureReader && !departureOperationReader) {
    return null;
  }

  const overview = inquiries.isSuccess ? inquiries.data : undefined;
  const names = new Map(Object.entries(retreatLabels));
  const departureTotal = departures.isSuccess
    ? departures.data.total
    : undefined;
  const upcoming = departures.isSuccess ? departures.data.items : [];
  const alerts = departureAlerts.isSuccess ? departureAlerts.data : undefined;
  const inquiryCards = [
    {
      label: "newInquiries",
      value: overview?.newCount,
      icon: Inbox,
      href: "/dashboard/inquiries?status=new",
      query: inquiries,
    },
    {
      label: "unassigned",
      value: overview?.unassignedCount,
      icon: UserRoundSearch,
      href: "/dashboard/inquiries?queue=unassigned",
      query: inquiries,
    },
    {
      label: "followUps",
      value: overview?.followUpCount,
      icon: CalendarClock,
      href: "/dashboard/inquiries?queue=follow-up",
      query: inquiries,
    },
  ] as const;
  const alertCards = [
    {
      label: "overview.missingMeetingDepartures",
      value: alerts?.missingMeetingDepartures,
      icon: MapPin,
      href:
        alerts &&
        departureOperationAlertPath(
          alerts.dateFrom,
          alerts.dateTo,
          "missingMeeting",
        ),
      query: departureAlerts,
    },
    {
      label: "overview.missingPassengers",
      value: alerts?.missingPassengers,
      icon: UserRoundSearch,
      href:
        alerts &&
        departureOperationAlertPath(
          alerts.dateFrom,
          alerts.dateTo,
          "missingPassengers",
        ),
      query: departureAlerts,
    },
  ] as const;
  const cards = [
    ...(inquiryReader ? inquiryCards : []),
    ...(departureReader
      ? [
          {
            label: "upcoming" as const,
            value: departureTotal,
            icon: CalendarDays,
            href: "/dashboard/departures",
            query: departures,
          },
        ]
      : []),
    ...(departureOperationReader ? alertCards : []),
  ] as const;

  return (
    <section
      aria-labelledby="dashboard-operations-heading"
      className="grid gap-4"
    >
      <h2
        id="dashboard-operations-heading"
        className="text-lg font-semibold tracking-tight"
      >
        {t("operationsHeading")}
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
        {cards.map(
          ({
            label,
            value,
            icon: Icon,
            href,
            query: { isPending, isError },
          }) => {
            return (
              <Card
                key={label}
                size="sm"
                className="min-w-0 gap-0 p-0 transition-colors has-[a:hover]:ring-primary/50"
              >
                <OverviewLink
                  href={href}
                  className="flex h-full min-w-0 items-center gap-3 rounded-xl p-3 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className="shrink-0 rounded-lg bg-accent p-2 text-accent-foreground"
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm leading-tight font-medium text-muted-foreground">
                      {t(label)}
                    </p>
                    {isPending ? (
                      <Skeleton aria-hidden className="mt-1.5 h-5 w-10" />
                    ) : isError ? (
                      <p className="mt-0.5 text-sm font-medium text-destructive">
                        {t("overview.operationsUnavailable")}
                      </p>
                    ) : (
                      <p className="text-xl leading-tight font-semibold tracking-tight tabular-nums">
                        {value === undefined ? "—" : format.number(value)}
                      </p>
                    )}
                  </div>
                </OverviewLink>
              </Card>
            );
          },
        )}
      </div>
      <div
        className={
          inquiryReader && departureReader
            ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)]"
            : "grid items-start gap-4"
        }
      >
        {inquiryReader && (
          <Card className="@container min-w-0 gap-0 py-0">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
              <h3 className="text-base font-semibold tracking-tight">
                {t("recentInquiries")}
              </h3>
              <OverviewLink
                actionOnly
                href="/dashboard/inquiries"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("viewAll")}
                <ArrowRight />
              </OverviewLink>
            </div>
            {inquiries.isPending && (
              <div className="space-y-3 border-t px-4 py-4 sm:px-5">
                <span role="status" className="sr-only">
                  {common("loading")}
                </span>
                <Skeleton aria-hidden className="h-8 w-full" />
                <Skeleton aria-hidden className="h-8 w-full" />
              </div>
            )}
            {inquiries.isError && (
              <div className="border-t px-4 sm:px-5">
                <OperationsLoadError
                  message={t("inquiry.overviewFailed")}
                  retryLabel={t("overview.retryInquiries")}
                  isFetching={inquiries.isFetching}
                  retry={inquiries.refetch}
                />
              </div>
            )}
            {overview && overview.recent.length === 0 && (
              <p className="border-t px-4 py-3 text-sm sm:px-5">
                {t("noResults")}
              </p>
            )}
            {overview && overview.recent.length > 0 && (
              <Table role="table" className="@max-lg:block">
                <TableHeader role="rowgroup" className="@max-lg:sr-only">
                  <TableRow role="row" className="border-t bg-muted/40">
                    <TableHead role="columnheader" className="ps-5">
                      {t("fields.guest")}
                    </TableHead>
                    <TableHead role="columnheader">
                      {t("fields.tour")}
                    </TableHead>
                    <TableHead role="columnheader" className="pe-5">
                      {t("status")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody
                  role="rowgroup"
                  className="@max-lg:block @max-lg:border-t"
                >
                  {overview.recent.map((row) => (
                    <TableRow
                      key={row.id}
                      role="row"
                      className="@max-lg:grid @max-lg:grid-cols-[minmax(0,1fr)_auto] @max-lg:items-start @max-lg:gap-x-3 @max-lg:gap-y-1 @max-lg:px-4 @max-lg:py-3"
                    >
                      <TableCell
                        role="cell"
                        className="py-3 ps-5 @max-lg:col-span-full @max-lg:p-0 @max-lg:whitespace-normal"
                      >
                        <OverviewLink
                          href={dashboardPath("inquiries", row.id)}
                          className="hover:[&:any-link]:text-table-action focus-visible:text-table-action"
                        >
                          <InquiryIdentity row={row} />
                        </OverviewLink>
                      </TableCell>
                      <TableCell
                        role="cell"
                        className="max-w-52 whitespace-normal @max-lg:max-w-none @max-lg:p-0 @max-lg:wrap-anywhere"
                      >
                        {names.get(row.retreatSlug ?? "") ??
                          (row.retreatSlug || "—")}
                      </TableCell>
                      <TableCell role="cell" className="pe-5 @max-lg:p-0">
                        <DashboardStatusBadge status={row.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        )}
        {departureReader && (
          <Card className="min-w-0 gap-0 py-0">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
              <h3 className="text-base font-semibold tracking-tight">
                {t("upcoming")}
              </h3>
              <OverviewLink
                actionOnly
                href="/dashboard/departures"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("viewAll")}
                <ArrowRight />
              </OverviewLink>
            </div>
            <div className="px-4 pb-3 sm:px-5">
              {departures.isPending && (
                <div className="space-y-3 py-3">
                  <span role="status" className="sr-only">
                    {common("loading")}
                  </span>
                  <Skeleton aria-hidden className="h-8 w-full" />
                  <Skeleton aria-hidden className="h-8 w-full" />
                </div>
              )}
              {departures.isError && (
                <OperationsLoadError
                  message={t("departure.overviewFailed")}
                  retryLabel={t("overview.retryDepartures")}
                  isFetching={departures.isFetching}
                  retry={departures.refetch}
                />
              )}
              {departures.isSuccess && upcoming.length === 0 && (
                <p className="py-3 text-sm text-muted-foreground">
                  {t("noResults")}
                </p>
              )}
              {upcoming.map((item) => {
                const confirmedSeats = canReadBookings
                  ? item.confirmedSeats
                  : undefined;

                return (
                  <OverviewLink
                    key={item.id}
                    href={dashboardPath("departures", item.id)}
                    className="group flex items-start gap-3 border-b py-3 last:border-0"
                  >
                    <CalendarDays
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 font-medium wrap-break-word group-hover:text-primary">
                          {item.tourTitle}
                        </span>
                        <span className="whitespace-nowrap tabular-nums">
                          {format.number(item.priceVnd, vndFormatOptions)}
                        </span>
                      </div>
                      <time
                        dateTime={item.departureDate}
                        className="block text-xs text-muted-foreground"
                      >
                        {formatDateOnly(item.departureDate)}
                      </time>
                      {confirmedSeats != null ? (
                        <OverviewSeatProgress
                          count={confirmedSeats}
                          capacity={item.capacity}
                          compact
                        />
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {t("departure.capacityOverview", {
                            count: item.capacity,
                          })}
                        </p>
                      )}
                    </div>
                  </OverviewLink>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </section>
  );
}

function OperationsLoadError({
  message,
  retryLabel,
  isFetching,
  retry,
}: {
  message: string;
  retryLabel: string;
  isFetching: boolean;
  retry: () => void;
}) {
  const t = useTranslations("errorScreens");

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <span role="status">{message}</span>
      <Button
        size="sm"
        variant="outline"
        aria-label={retryLabel}
        disabled={isFetching}
        onClick={() => retry()}
      >
        {t("retry")}
      </Button>
    </div>
  );
}
