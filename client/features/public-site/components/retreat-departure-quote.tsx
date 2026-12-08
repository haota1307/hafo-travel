"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  getGuestCounts,
  GuestCountsSchema,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import type { TourDeparture } from "@/features/departures/departures.schema";
import type { GuestAgeRules } from "@/features/tours/tours.schema";
import { DepartureSelectionFields } from "./departure-selection-fields";
import { PublicButton } from "./public-button";

export function RetreatDepartureQuote({
  slug,
  departures,
  guestAgeRules,
  canSubmitInquiry,
  editing,
}: {
  slug: string;
  departures: TourDeparture[];
  guestAgeRules?: GuestAgeRules;
  canSubmitInquiry: boolean;
  editing: boolean;
}) {
  const t = useTranslations("publicSite");
  const [departureId, setDepartureId] = useState<string>();
  const [counts, setCounts] = useState<Partial<GuestCounts>>({
    adultCount: 1,
    childCount: 0,
    infantCount: 0,
  });
  const departure =
    departures.find(({ id }) => id === departureId) ?? departures[0];
  const guests = GuestCountsSchema.safeParse(getGuestCounts(counts));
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

  return (
    <>
      {departure && (
        <section className="retreat-departures">
          <h2 className="body-lg">{t("tourDepartures")}</h2>
          <DepartureSelectionFields
            departures={departures}
            departure={departure}
            guestAgeRules={guestAgeRules}
            counts={counts}
            onDepartureChange={setDepartureId}
            onCountsChange={setCounts}
            disabled={editing}
          />
        </section>
      )}
      <PublicButton
        disabled={disabled}
        href={disabled ? undefined : { pathname: "/contacts", query }}
        type="button"
      >
        {t(departure ? "departureQuote.enquire" : "getInTouch")}
      </PublicButton>
    </>
  );
}
