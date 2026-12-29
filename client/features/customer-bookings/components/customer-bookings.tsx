"use client";

import { CalendarDays, ImageIcon, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { PublicButton } from "@/features/public-site/components/public-button";
import { PublicImage } from "@/features/public-site/components/public-image";
import { Link } from "@/i18n/navigation";
import { vndFormatOptions } from "@/lib/utils";
import { useCustomerBookings } from "../customer-bookings.queries";
import {
  CustomerBookingsTabSchema,
  type CustomerBookingCard,
  type CustomerBookingsTab,
} from "../customer-bookings.schema";

function BookingCard({ booking }: { booking: CustomerBookingCard }) {
  const t = useTranslations("customerBookings");
  const format = useFormatter();

  return (
    <Card className="gap-0 py-0 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)]">
      <div className="relative aspect-video bg-muted sm:aspect-auto">
        {booking.image ? (
          <PublicImage
            src={booking.image}
            alt=""
            decorative
            className="absolute inset-0 size-full object-cover"
            sizes="(max-width: 639px) 100vw, 176px"
          />
        ) : (
          <div
            className="absolute inset-0 grid place-items-center text-muted-foreground"
            aria-hidden="true"
          >
            <ImageIcon className="size-7" />
          </div>
        )}
      </div>
      <CardContent className="grid min-w-0 gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-muted-foreground">
            {booking.code}
          </span>
          <StatusBadge
            tone={
              booking.status === "confirmed"
                ? "success"
                : booking.status === "pending"
                  ? "warning"
                  : "error"
            }
          >
            {t(`status.${booking.status}`)}
          </StatusBadge>
          {booking.tripPhase && (
            <StatusBadge tone="info">
              {t(`tabs.${booking.tripPhase}`)}
            </StatusBadge>
          )}
        </div>
        <h3 className="text-lg font-semibold break-words">
          {booking.tourTitle}
        </h3>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="size-4" aria-hidden="true" />
            <time dateTime={booking.departureDate}>
              {format.dateTime(new Date(`${booking.departureDate}T00:00:00Z`), {
                dateStyle: "medium",
                timeZone: "UTC",
              })}
            </time>
          </span>
          <span className="inline-flex items-center gap-2">
            <Users className="size-4" aria-hidden="true" />
            {t("guests", { count: booking.guestCount })}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="flex flex-wrap gap-x-2">
            <span className="text-muted-foreground">{t("total")}</span>
            <strong>{format.number(booking.totalVnd, vndFormatOptions)}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <PublicButton
              href={`/account/bookings/${booking.id}`}
              variant="outline"
            >
              {t("details")}
            </PublicButton>
            {booking.canReview && (
              <PublicButton href={`/account/bookings/${booking.id}#review`}>
                {t("review.action")}
              </PublicButton>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function CustomerBookings({
  userId,
  tab,
}: {
  userId: string;
  tab: CustomerBookingsTab;
}) {
  const t = useTranslations("customerBookings");
  const publicSite = useTranslations("publicSite");
  const bookings = useCustomerBookings(userId);
  const items = bookings.data?.items.filter(
    (booking) =>
      tab === "all" || tab === booking.status || tab === booking.tripPhase,
  );

  return (
    <section
      id="booked-tours"
      aria-labelledby="booked-tours-title"
      className="grid min-w-0 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="booked-tours-title" className="h4">
          {t("title")}
        </h2>
        <PublicButton href="/retreats">
          {publicSite("exploreRetreats")}
        </PublicButton>
      </div>
      <nav aria-label={t("title")} className="flex flex-wrap gap-2">
        {CustomerBookingsTabSchema.options.map((value) => (
          <Link
            key={value}
            href={{
              pathname: "/account",
              query: value === "all" ? undefined : { bookings: value },
            }}
            scroll={false}
            aria-current={value === tab ? "page" : undefined}
            className="inline-flex min-h-10 items-center rounded-full border border-border px-3 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
          >
            {t(`tabs.${value}`)}
          </Link>
        ))}
      </nav>
      {bookings.isPending ? (
        <p role="status" className="py-8 text-muted-foreground">
          {t("loading")}
        </p>
      ) : bookings.isError && !items ? (
        <div className="grid justify-items-start gap-3 py-6">
          <p role="alert">{t("loadError")}</p>
          <PublicButton
            type="button"
            variant="outline"
            withArrow={false}
            disabled={bookings.isFetching}
            onClick={() => bookings.refetch()}
          >
            {t("retry")}
          </PublicButton>
        </div>
      ) : items?.length ? (
        <ul className="grid gap-4">
          {items.map((booking) => (
            <li key={booking.id}>
              <BookingCard booking={booking} />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="py-8 text-muted-foreground">
          {t(tab === "all" ? "empty" : "emptyTab")}
        </p>
      )}
    </section>
  );
}
