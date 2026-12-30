"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { HttpError } from "@/lib/http";
import {
  useBookingCountOptions,
  useBookingChangeDepartureOptions,
  useChangeBookingDeparture,
  useExtendBookingHold,
  useUpdateBookingContact,
  useUpdateBookingCounts,
  type BookingReader,
} from "../bookings.queries";
import {
  contactSchema,
  type Booking,
  type ChangeBookingDepartureInput,
  type WriteBooking,
} from "../bookings.schema";
import { BookingForm } from "./booking-form";

const errors: Record<string, string> = {
  BOOKING_DEPARTURE_PRICE_CHANGED: "replacementPriceChanged",
  BOOKING_CAPACITY_EXCEEDED: "capacityExceeded",
  BOOKING_PRICE_UNAVAILABLE: "priceUnavailable",
  BOOKING_DEPARTURE_UNAVAILABLE: "departureUnavailable",
  BOOKING_PASSENGERS_INVALID: "countsPassengersInvalid",
  BOOKING_REASON_REQUIRED: "countsReasonRequired",
  BOOKING_ADJUSTMENT_INVALID: "adjustmentInvalid",
  BOOKING_HOLD_INVALID: "extendHoldError",
  BOOKING_CONFIRM_REQUIRED: "departureConfirmRequired",
};

export function BookingEditForm({
  booking,
  canUpdate,
  canAdjustPrice = false,
  canChangeDeparture,
  reader,
  locale,
  pending,
  onPendingChange,
  onClose,
}: {
  booking: Booking;
  canAdjustPrice?: boolean;
  canUpdate: boolean;
  canChangeDeparture: boolean;
  reader: BookingReader;
  locale: string;
  pending: boolean;
  onPendingChange: (pending: boolean) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.booking");
  const options = useBookingCountOptions(reader, locale, booking.id, canUpdate);
  const trips = useBookingChangeDepartureOptions(
    reader,
    locale,
    booking.id,
    canChangeDeparture,
  );
  const move = useChangeBookingDeparture(reader, locale);
  const counts = useUpdateBookingCounts(reader, locale);
  const contact = useUpdateBookingContact(reader, locale);
  const extend = useExtendBookingHold(reader, locale);
  const [holdRejected, setHoldRejected] = useState(false);
  const [original, setOriginal] = useState(booking);

  async function save(
    input: WriteBooking,
    reason?: string,
    replacement?: ChangeBookingDepartureInput,
  ) {
    const details = contactSchema.safeParse(input);
    const { id } = booking;
    const { adultCount, childCount, infantCount, holdExpiresAt } = input;

    const moving = input.departureId !== original.departureId;

    if (!details.success || (moving && !canChangeDeparture)) {
      toast.add({ type: "error", title: t("invalid") });

      return;
    }

    onPendingChange(true);
    setHoldRejected(false);
    let saved = original;
    let fallback = "departureChangeUnavailable";

    try {
      if (moving) {
        const updated = await move.mutateAsync({
          id,
          sourceDepartureId: original.departureId,
          departureId: input.departureId,
          ...replacement,
          reason,
        });
        saved = {
          ...saved,
          departureId: updated.departureId,
          holdExpiresAt: updated.holdExpiresAt,
        };
      }
      if (!canUpdate) {
        onClose();

        return;
      }

      fallback = "countsUnavailable";

      if (
        adultCount !== original.adultCount ||
        childCount !== original.childCount ||
        infantCount !== original.infantCount
      ) {
        await counts.mutateAsync({
          id,
          adultCount,
          childCount,
          infantCount,
          reason,
        });
        saved = { ...saved, adultCount, childCount, infantCount };
      }

      fallback = "extendHoldError";

      if (
        holdExpiresAt &&
        Date.parse(holdExpiresAt) !== Date.parse(saved.holdExpiresAt)
      ) {
        await extend.mutateAsync({ id, holdExpiresAt });
        saved = { ...saved, holdExpiresAt };
      }

      fallback = "contactSaveError";

      if (
        details.data.name !== original.name ||
        details.data.email !== (original.email ?? "") ||
        details.data.phoneNumber !== (original.phoneNumber ?? "") ||
        details.data.note !== (original.note ?? "")
      ) {
        await contact.mutateAsync({ id, ...details.data });
      }

      onClose();
    } catch (cause) {
      const partial = saved !== original;
      const message =
        cause instanceof HttpError
          ? (errors[cause.message] ?? fallback)
          : fallback;

      if (message === "replacementPriceChanged") {
        void trips.refetch();
      }

      if (partial) {
        setOriginal(saved);
      }

      if (message === "extendHoldError") {
        setHoldRejected(true);

        if (partial) {
          toast.add({ type: "error", title: t("partialSave") });
        }

        return;
      }

      toast.add({
        type: "error",
        title: t(message),
        description: partial ? t("partialSave") : undefined,
      });
    } finally {
      onPendingChange(false);
    }
  }

  if (canUpdate && options.isPending) {
    return <p role="status">{t("loading")}</p>;
  }
  if (canUpdate && options.isError && !options.data) {
    return (
      <PageError
        onRetry={() => options.refetch()}
        retrying={options.isFetching}
      />
    );
  }

  const departure = {
    id: booking.departureId,
    tourId: booking.tourId,
    guestAgeRules: booking.guestAgeRules,
    tourSlug: options.data?.tourSlug ?? "",
    code: booking.departureCode,
    tourTitle: booking.tourTitle,
    departureDate: booking.departureDate,
    remainingSeats: canUpdate ? options.data?.remainingSeats : undefined,
    capacity: canUpdate ? options.data?.capacity : undefined,
    priceVnd: booking.adultPriceVnd,
    childPriceVnd: booking.childPriceVnd ?? options.data?.childPriceVnd,
    infantPriceVnd: booking.infantPriceVnd ?? options.data?.infantPriceVnd,
  };
  const targets = canChangeDeparture ? (trips.data ?? []) : [];

  return (
    <BookingForm
      booking={booking}
      canUpdate={canUpdate}
      canAdjustPrice={canAdjustPrice}
      canChangeDeparture={canChangeDeparture}
      departureError={canChangeDeparture && trips.isError}
      departures={[departure, ...targets]}
      canConfirm={false}
      initialValues={{
        departureId: original.departureId,
        name: original.name,
        phoneNumber: original.phoneNumber ?? "",
        email: original.email ?? "",
        adultCount: original.adultCount,
        childCount: original.childCount,
        infantCount: original.infantCount,
        note: original.note ?? "",
        holdExpiresAt:
          original.status === "pending"
            ? new Date(Date.parse(original.holdExpiresAt) + 7 * 3600000)
                .toISOString()
                .slice(0, 19)
            : undefined,
      }}
      pending={pending}
      holdRejected={holdRejected}
      onSave={save}
      onClose={onClose}
    />
  );
}
