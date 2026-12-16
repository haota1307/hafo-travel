"use client";

import { useState } from "react";
import { useNow, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { useCancelBooking, type BookingReader } from "../bookings.queries";
import type { Booking } from "../bookings.schema";

export function BookingCancellation({
  booking,
  reader,
  locale,
  canCancel,
  now,
}: {
  booking: Booking;
  reader: BookingReader;
  locale: string;
  canCancel: boolean;
  now?: number;
}) {
  const t = useTranslations("dashboard.booking");
  const currentTime = useNow({ updateInterval: 1000 });
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const cancel = useCancelBooking(reader, locale);
  const timestamp = now ?? currentTime.getTime();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(timestamp);
  const reasons = [
    "customer_requested",
    "unpaid",
    "departure_cancelled",
    "duplicate",
    "other",
    "hold_expired",
  ] as const;

  if (booking.status === "cancelled") {
    const savedReason = reasons.find(
      (value) => value === booking.cancellationReason,
    );

    return (
      <div className="grid gap-3">
        <p>
          {t("cancellationReason")}:{" "}
          {savedReason ? t(`cancellationReasons.${savedReason}`) : "—"}
        </p>
        {booking.cancellationNote && (
          <p className="whitespace-pre-wrap wrap-anywhere">
            {booking.cancellationNote}
          </p>
        )}
      </div>
    );
  }
  if (
    !canCancel ||
    booking.departureDate < today ||
    (booking.status === "pending" &&
      Date.parse(booking.holdExpiresAt) <= timestamp)
  ) {
    return null;
  }

  return (
    <form
      className="grid gap-3 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (reason) {
          cancel.mutate({ id: booking.id, reason, note });
        }
      }}
    >
      <FormCombobox
        name="cancellationReason"
        label={t("cancellationReason")}
        required
        options={reasons
          .filter((value) => value !== "hold_expired")
          .map((value) => ({
            value,
            label: t(`cancellationReasons.${value}`),
          }))}
        selection={{
          value: reason,
          onChange: setReason,
          onBlur: () => {},
          invalid: false,
        }}
      />
      <Field>
        <FieldLabel htmlFor="cancellationNote">
          {t("cancellationNote")}
        </FieldLabel>
        <Textarea
          id="cancellationNote"
          value={note}
          maxLength={5000}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {cancel.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("cancelUnavailable")}
        </p>
      )}
      <Button
        type="submit"
        variant="destructive"
        disabled={!reason || cancel.isPending}
      >
        {t("cancelBooking")}
      </Button>
    </form>
  );
}
