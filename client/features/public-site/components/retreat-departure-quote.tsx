"use client";

import { useTourSelection } from "@/features/assistant/selection";
import { CartAction } from "@/features/cart/components/cart-action";
import { useDepartureQuote } from "@/features/cart/cart.queries";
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
  useTourSelection(editing ? undefined : slug, departure?.id, counts);
  const guests = GuestCountsSchema.safeParse(getGuestCounts(counts));
  const preview =
    booking && departure && guests.success
      ? getBookingQuote(departure, guests.data, booking.today)
      : undefined;
  const live = useDepartureQuote(
    slug,
    booking && departure && guests.success && !editing
      ? { departureId: departure.id, ...guests.data }
      : undefined,
  );
  const quote = live.data;
  const selected =
    quote && quote.priceVnd !== undefined && departure
      ? {
          ...departure,
          departureDate: quote.departureDate,
          priceVnd: quote.priceVnd,
          childPriceVnd: quote.childPriceVnd,
          infantPriceVnd: quote.infantPriceVnd,
          remainingSeats: quote.remainingSeats,
        }
      : departure;
  const issue = live.isError
    ? "seatAvailabilityUnknown"
    : quote
      ? quote.issue
      : preview?.issue;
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
  const checkExistingHold = isBookingCapacityIssue(issue);
  const continueHref =
    (!issue || checkExistingHold) && booking && departure && guests.success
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
              departures={departures.map((trip) =>
                selected && trip.id === selected.id ? selected : trip,
              )}
              departure={selected}
              quoteTotal={
                quote || live.isError ? (quote?.totalVnd ?? null) : undefined
              }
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
          {issue && issue !== "sameDay" && (
            <p role="status" className="text-sm text-muted-foreground">
              {issue === "adultRequired"
                ? t("departureQuote.adultRequired")
                : t(`booking.${issue}`, { limit: MAX_ONLINE_GUESTS })}
              {live.isError && (
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => live.refetch()}
                >
                  {t("departureQuote.retry")}
                </button>
              )}
            </p>
          )}
        </section>
      )}
      {booking && departure ? (
        <div className="retreat-booking-actions">
          {quote && !live.isError && <CartAction quote={quote} />}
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
            <Link
              href={inquiry}
              className="basis-full text-center text-sm underline underline-offset-4"
            >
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
