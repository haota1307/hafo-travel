"use client";

import { useFormatter, useTranslations } from "next-intl";
import { vndFormatOptions } from "@/lib/utils";
import type { Booking } from "../bookings.schema";

export function BookingBalanceNotice({
  booking,
  newTotal,
}: {
  booking: Booking;
  newTotal?: number;
}) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();

  const retained = booking.retainedVnd ?? booking.paidVnd;

  if (retained === undefined || booking.status === "cancelled") {
    return null;
  }

  const total = newTotal ?? booking.totalVnd;
  const due = total - retained;

  if (
    !Number.isSafeInteger(due) ||
    total < 0 ||
    (newTotal === undefined && due >= 0)
  ) {
    return null;
  }

  return (
    <div className="grid gap-2 text-sm" aria-live="polite">
      {newTotal !== undefined && (
        <div className="flex justify-between gap-3">
          <span>{t("remainingVnd")}</span>
          <span>{format.number(Math.max(0, due), vndFormatOptions)}</span>
        </div>
      )}
      {due < 0 && (
        <p role="alert" className="text-destructive">
          {t("overpaid")} · {format.number(-due, vndFormatOptions)}.{" "}
          {t("noAutomaticRefund")}
        </p>
      )}
      {total < booking.totalVnd && (
        <p className="text-muted-foreground">{t("cancelExcessRequests")}</p>
      )}
    </div>
  );
}
