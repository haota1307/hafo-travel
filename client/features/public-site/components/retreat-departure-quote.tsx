"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  getBookingQuote,
  isBookingCapacityIssue,
  MAX_ONLINE_GUESTS,
  type BookingSelection,
} from "@/features/customer-bookings/booking-selection";
import {
  getGuestCounts,
  GuestCountsSchema,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import type { TourDeparture } from "@/features/departures/departures.schema";
import type { GuestAgeRules } from "@/features/tours/tours.schema";
import { Link } from "@/i18n/navigation";
import { DepartureSelectionFields } from "./departure-selection-fields";
import { PublicButton } from "./public-button";

export function RetreatDepartureQuote({
  slug,
  departures,
  guestAgeRules,
  canSubmitInquiry,
  editing,
  booking,
}: {
  slug: string;
  departures: TourDeparture[];
  guestAgeRules?: GuestAgeRules;
  canSubmitInquiry: boolean;
  editing: boolean;
  booking?: {
    path: string;
    today: string;
    selection?: BookingSelection;
  };
}) {
  const t = useTranslations("publicSite");
  const [departureId, setDepartureId] = useState(
    booking?.selection?.departureId,
  );
  const [counts, setCounts] = useState<Partial<GuestCounts>>(
    booking?.selection
      ? getGuestCounts(booking.selection)
      : { adultCount: 1, childCount: 0, infantCount: 0 },
  );
  const departure =
    departures.find(({ id }) => id === departureId) ?? departures[0];
  const guests = GuestCountsSchema.safeParse(getGuestCounts(counts));
  const quote =
    booking && departure && guests.success
      ? getBookingQuote(departure, guests.data, booking.today)
      : undefined;
  const disabled = !canSubmitInquiry || Boolean(departure && !guests.success);
  const query = {
    retreat: slug,
    ...(departure &&
      guests.success && {
        departureId: departure.id,
        departureDate: departure.departureDate,
        ...guests.data,
      }),
  };
  const inquiry = { pathname: "/contacts", query };
  const checkExistingHold = isBookingCapacityIssue(quote?.issue);
  const continueHref =
    (quote?.total !== undefined || checkExistingHold) &&
    booking &&
    departure &&
    guests.success
      ? {
          pathname: booking.path,
          query: { departureId: departure.id, ...guests.data },
        }
      : undefined;

  return (
    <>
      {(departure || booking) && (
        <section className="retreat-departures">
          <h2 className="body-lg">
            {t(booking ? "booking.selectDeparture" : "tourDepartures")}
          </h2>
          {departure ? (
            <DepartureSelectionFields
              departures={departures}
              departure={departure}
              guestAgeRules={guestAgeRules}
              counts={counts}
              onDepartureChange={setDepartureId}
              onCountsChange={setCounts}
              disabled={editing}
              showAvailability={Boolean(booking)}
            />
          ) : (
            <p role="status">{t("booking.noDepartures")}</p>
          )}
          {quote?.issue && (
            <p role="status" className="text-sm text-muted-foreground">
              {t(`booking.${quote.issue}`, { limit: MAX_ONLINE_GUESTS })}
            </p>
          )}
        </section>
      )}
      {booking && departure ? (
        <div className="grid gap-2">
          <PublicButton
            disabled={!continueHref}
            href={continueHref}
            type="button"
          >
            {t(
              checkExistingHold
                ? "booking.checkPendingBooking"
                : "booking.continue",
            )}
          </PublicButton>
          {canSubmitInquiry && (
            <Link href={inquiry} className="text-center text-sm underline">
              {t("getInTouch")}
            </Link>
          )}
        </div>
      ) : (
        <PublicButton
          disabled={disabled}
          href={disabled ? undefined : inquiry}
          type="button"
        >
          {t(departure ? "departureQuote.enquire" : "getInTouch")}
        </PublicButton>
      )}
    </>
  );
}
