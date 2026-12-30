"use client";

import {
  DashboardSheetFooter,
  SheetDraft,
} from "@/features/dashboard/components/dashboard-sheet";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmBooking, type BookingReader } from "../bookings.queries";
import type { Booking } from "../bookings.schema";

export function BookingConfirmation({
  booking,
  reader,
  locale,
  canConfirm,
  now,
  onClose,
}: {
  booking: Booking;
  reader: BookingReader;
  locale: string;
  canConfirm: boolean;
  now?: number;
  onClose?: () => void;
}) {
  const t = useTranslations("dashboard.booking");
  const [timestamp, setTimestamp] = useState(() => now ?? Date.now());
  const [note, setNote] = useState("");
  const confirm = useConfirmBooking(reader, locale);

  useEffect(() => {
    const timer = setInterval(() => setTimestamp(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(timestamp);

  if (
    !canConfirm ||
    booking.status !== "pending" ||
    Date.parse(booking.holdExpiresAt) <= timestamp ||
    booking.departureDate < today
  ) {
    return null;
  }

  return (
    <form
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        confirm.mutate({ id: booking.id, note });
      }}
    >
      <SheetDraft dirty={Boolean(note)} />
      <Field>
        <FieldLabel htmlFor="confirmation-note">
          {t("confirmationNote")}
        </FieldLabel>
        <Textarea
          id="confirmation-note"
          value={note}
          maxLength={5000}
          disabled={confirm.isPending}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <p className="text-sm text-muted-foreground">{t("confirmationHelp")}</p>
      {confirm.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("confirmUnavailable")}
        </p>
      )}
      <DashboardSheetFooter onClose={onClose} pending={confirm.isPending}>
        <Button type="submit" disabled={confirm.isPending}>
          {t("confirmBooking")}
        </Button>
      </DashboardSheetFooter>
    </form>
  );
}
