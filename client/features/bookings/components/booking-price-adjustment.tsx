"use client";

import {
  DashboardEditFooter,
  SheetDraft,
} from "@/features/dashboard/components/dashboard-sheet";
import { useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { vndFormatOptions } from "@/lib/utils";
import { useAdjustBookingPrice, type BookingReader } from "../bookings.queries";
import type { Booking } from "../bookings.schema";
import { BookingBalanceNotice } from "./booking-balance-notice";

export function canAdjustBookingPrice(booking: Booking, timestamp: number) {
  if (
    booking.departureOperationStatus === "departed" ||
    booking.departureOperationStatus === "completed"
  ) {
    return booking.status === "confirmed";
  }

  return (
    booking.departureOperationStatus !== "cancelled" &&
    booking.status !== "cancelled" &&
    (booking.status !== "pending" ||
      Date.parse(booking.holdExpiresAt) > timestamp) &&
    timestamp <
      Date.parse(`${booking.departureDate}T00:00:00+07:00`) + 86_400_000
  );
}

export function BookingPriceAdjustment({
  booking,
  reader,
  locale,
  canAdjustPrice,
  onClose,
  onPendingChange,
  now,
}: {
  booking: Booking;
  reader: BookingReader;
  locale: string;
  canAdjustPrice: boolean;
  onClose: () => void;
  onPendingChange: (pending: boolean) => void;
  now?: number;
}) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();
  const currentTime = useNow({ updateInterval: 1000 });
  const timestamp = now ?? currentTime.getTime();
  const [discountVnd, setDiscountVnd] = useState(booking.discountVnd ?? 0);
  const [surchargeVnd, setSurchargeVnd] = useState(booking.surchargeVnd ?? 0);
  const [discountReason, setDiscountReason] = useState(
    booking.discountReason ?? "",
  );
  const [surchargeReason, setSurchargeReason] = useState(
    booking.surchargeReason ?? "",
  );
  const [invalid, setInvalid] = useState(false);
  const save = useAdjustBookingPrice(reader, locale);
  const subtotal =
    booking.adultCount * booking.adultPriceVnd +
    booking.childCount * (booking.childPriceVnd ?? 0) +
    booking.infantCount * (booking.infantPriceVnd ?? 0);
  const total = subtotal - discountVnd + surchargeVnd;
  const discountRequired =
    discountVnd > 0 || discountVnd !== (booking.discountVnd ?? 0);
  const surchargeRequired =
    surchargeVnd > 0 || surchargeVnd !== (booking.surchargeVnd ?? 0);

  if (!canAdjustPrice || !canAdjustBookingPrice(booking, timestamp)) {
    return null;
  }

  return (
    <form
      className="flex grow shrink-0 flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        const invalid =
          !Number.isSafeInteger(total) ||
          total < 0 ||
          !Number.isSafeInteger(discountVnd) ||
          discountVnd < 0 ||
          !Number.isSafeInteger(surchargeVnd) ||
          surchargeVnd < 0 ||
          (discountRequired && !discountReason.trim()) ||
          (surchargeRequired && !surchargeReason.trim());
        setInvalid(invalid);

        if (invalid) {
          return;
        }

        onPendingChange(true);
        save.mutate(
          {
            id: booking.id,
            discountVnd,
            surchargeVnd,
            discountReason,
            surchargeReason,
          },
          {
            onSuccess: onClose,
            onSettled: () => onPendingChange(false),
          },
        );
      }}
    >
      <SheetDraft
        dirty={
          discountVnd !== (booking.discountVnd ?? 0) ||
          surchargeVnd !== (booking.surchargeVnd ?? 0) ||
          discountReason !== (booking.discountReason ?? "") ||
          surchargeReason !== (booking.surchargeReason ?? "")
        }
      />
      <fieldset className="grid min-w-0 gap-4" disabled={save.isPending}>
        <Field>
          <FieldLabel htmlFor="adjust-discount">{t("discountVnd")}</FieldLabel>
          <IntegerInput
            id="adjust-discount"
            value={discountVnd}
            onValueChange={(value) => setDiscountVnd(value ?? 0)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="adjust-discount-reason">
            {t("discountReason")}
            {discountRequired && (
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            )}
          </FieldLabel>
          <Textarea
            id="adjust-discount-reason"
            value={discountReason}
            onChange={(event) => setDiscountReason(event.target.value)}
            required={discountRequired}
            maxLength={5000}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="adjust-surcharge">
            {t("surchargeVnd")}
          </FieldLabel>
          <IntegerInput
            id="adjust-surcharge"
            value={surchargeVnd}
            onValueChange={(value) => setSurchargeVnd(value ?? 0)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="adjust-surcharge-reason">
            {t("surchargeReason")}
            {surchargeRequired && (
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            )}
          </FieldLabel>
          <Textarea
            id="adjust-surcharge-reason"
            value={surchargeReason}
            onChange={(event) => setSurchargeReason(event.target.value)}
            required={surchargeRequired}
            maxLength={5000}
          />
        </Field>
      </fieldset>
      <div
        className="flex justify-between gap-3 font-semibold"
        aria-live="polite"
      >
        <span>{t("total")}</span>
        <span>{format.number(total, vndFormatOptions)}</span>
      </div>
      <BookingBalanceNotice booking={booking} newTotal={total} />
      {(invalid || save.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t(invalid ? "adjustmentInvalid" : "adjustmentUnavailable")}
        </p>
      )}
      <DashboardEditFooter onCancel={onClose} pending={save.isPending} />
    </form>
  );
}
