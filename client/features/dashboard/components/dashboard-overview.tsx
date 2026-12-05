"use client";

import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  Inbox,
  UserRoundSearch,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import { PageHeading } from "@/components/shared/page-heading";
import { Button, buttonVariants } from "@/components/ui/button";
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
  href: string;
  className: string;
  children: ReactNode;
  actionOnly?: boolean;
}) {
  const { destinations } = useDashboardLayout();
  const [path] = href.split("?");

  if (destinations.some((page) => dashboardPath(page) === path)) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }

  return actionOnly ? null : <div className={className}>{children}</div>;
}

export function DashboardOverview({
  inquiryReader,
  departureReader,
  retreatLabels,
  today,
}: {
  inquiryReader: InquiryReader | null;
  departureReader: DepartureReader | null;
  retreatLabels: Record<string, string>;
  today: string;
}) {
  const format = useFormatter();
  const locale = useLocale();
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const errors = useTranslations("errorScreens");
  const inquiries = useGetInquiryOverview(inquiryReader);
  const departures = useDepartures(departureReader, {
    locale,
    page: 1,
    limit: 4,
    status: "open",
    upcoming: true,
  });
  const overview = inquiries.isSuccess ? inquiries.data : undefined;
  const names = new Map(Object.entries(retreatLabels));
  const inquiryCards = [
    {
      label: "newInquiries",
      value: overview?.newCount,
      icon: Inbox,
      href: "/dashboard/inquiries?status=new",
    },
    {
      label: "unassigned",
      value: overview?.unassignedCount,
      icon: UserRoundSearch,
      href: "/dashboard/inquiries?queue=unassigned",
    },
    {
      label: "followUps",
      value: overview?.followUpCount,
      icon: CalendarClock,
      href: "/dashboard/inquiries?queue=follow-up",
    },
  ] as const;
  const cards = [
    ...(inquiryReader ? inquiryCards : []),
    ...(departureReader
      ? [
          {
            label: "upcoming" as const,
            value: departures.data?.total,
            icon: CalendarDays,
            href: "/dashboard/departures",
          },
        ]
      : []),
  ] as const;
  const upcoming = departures.data?.items ?? [];

  return (
    <>
      <PageHeading
        title={t("nav.overview")}
        description={t("descriptions.overview")}
        action={
          <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="size-4" />
            {format.dateTime(new Date(today), {
              dateStyle: "short",
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </span>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, href }) => (
          <OverviewLink
            key={label}
            href={href}
            className="group flex items-start justify-between rounded-xl border bg-card p-4 text-card-foreground transition-colors hover:border-primary/50 sm:p-5"
          >
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                {t(label)}
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                {value ?? "—"}
              </p>
            </div>
            <span className="rounded-lg bg-accent p-2 text-accent-foreground">
              <Icon className="size-4" />
            </span>
          </OverviewLink>
        ))}
      </div>
      <div
        className={
          inquiryReader && departureReader
            ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)]"
            : "grid items-start gap-4"
        }
      >
        {inquiryReader && (
          <section className="min-w-0 overflow-hidden rounded-xl border">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
              <h2 className="text-lg font-semibold tracking-tight">
                {t("recentInquiries")}
              </h2>
              <OverviewLink
                actionOnly
                href="/dashboard/inquiries"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("viewAll")}
                <ArrowRight />
              </OverviewLink>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="border-t bg-muted/40">
                  <TableHead className="ps-5">{t("fields.guest")}</TableHead>
                  <TableHead>{t("fields.tour")}</TableHead>
                  <TableHead className="pe-5">{t("status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inquiries.isPending && (
                  <TableRow>
                    <TableCell colSpan={3} className="px-5">
                      <span role="status">{common("loading")}</span>
                    </TableCell>
                  </TableRow>
                )}
                {inquiries.isError && (
                  <TableRow>
                    <TableCell colSpan={3} className="px-5">
                      <div className="flex items-center justify-between gap-2">
                        <span role="status">{t("inquiry.overviewFailed")}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={inquiries.isFetching}
                          onClick={() => inquiries.refetch()}
                        >
                          {errors("retry")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {overview && !overview.recent.length && (
                  <TableRow>
                    <TableCell colSpan={3} className="px-5">
                      {t("noResults")}
                    </TableCell>
                  </TableRow>
                )}
                {overview?.recent.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="py-3 ps-5">
                      <OverviewLink
                        href={dashboardPath("inquiries", row.id)}
                        className="hover:underline"
                      >
                        <InquiryIdentity row={row} />
                      </OverviewLink>
                    </TableCell>
                    <TableCell className="max-w-52 whitespace-normal">
                      {names.get(row.retreatSlug ?? "") ??
                        (row.retreatSlug || "—")}
                    </TableCell>
                    <TableCell className="pe-5">
                      <DashboardStatusBadge status={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )}
        {departureReader && (
          <section className="min-w-0 overflow-hidden rounded-xl border">
            <div className="flex items-center justify-between gap-2 p-4 sm:p-5">
              <h2 className="text-lg font-semibold tracking-tight">
                {t("upcoming")}
              </h2>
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
                <p role="status" className="py-3 text-sm text-muted-foreground">
                  {common("loading")}
                </p>
              )}
              {departures.isError && (
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <span role="status">{t("departure.overviewFailed")}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={departures.isFetching}
                    onClick={() => departures.refetch()}
                  >
                    {errors("retry")}
                  </Button>
                </div>
              )}
              {departures.isSuccess && upcoming.length === 0 && (
                <p className="py-3 text-sm text-muted-foreground">
                  {t("noResults")}
                </p>
              )}
              {upcoming.map((item) => (
                <OverviewLink
                  key={item.id}
                  href={dashboardPath("departures", item.id)}
                  className="flex items-center gap-3 border-b py-3 last:border-0 hover:text-primary"
                >
                  <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.tourTitle}
                    </span>
                    <time
                      dateTime={item.departureDate}
                      className="text-xs text-muted-foreground"
                    >
                      {formatDateOnly(item.departureDate)}
                    </time>
                  </span>
                  <span className="text-sm tabular-nums">
                    {format.number(item.priceVnd, {
                      style: "currency",
                      currency: "VND",
                      maximumFractionDigits: 0,
                    })}
                  </span>
                </OverviewLink>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
