"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { PublicButton } from "@/features/public-site/components/public-button";
import { formatDateTime } from "@/lib/format-date-time";
import { useCreateCustomerBookingPayment } from "../customer-bookings.queries";
import type {
  CustomerBookingCreationSummary,
  CustomerBookingPaymentChoice,
} from "../customer-bookings.schema";
import { CustomerBookingPaymentTracker } from "./customer-booking-payment";

function CreateBookingPayment({
  booking,
  paymentChoice,
  reopened,
  userId,
}: {
  booking: CustomerBookingCreationSummary;
  paymentChoice: CustomerBookingPaymentChoice;
  reopened: boolean;
  userId: string;
}) {
  const t = useTranslations("publicSite.booking");
  const { data, isError, mutate } = useCreateCustomerBookingPayment(
    booking.id,
    userId,
  );
  const started = useRef(false);

  useEffect(() => {
    if (!reopened && !started.current) {
      started.current = true;
      mutate(paymentChoice);
    }
  }, [mutate, paymentChoice, reopened]);

  if (data) {
    return (
      <CustomerBookingPaymentTracker initialPayment={data} userId={userId} />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="h4" role="status">
        {t(reopened ? "bookingReopened" : "bookingHeld")}
      </h1>
      <p>{t("bookingCode", { code: booking.code })}</p>
      <p>
        {t("holdExpiry", { dateTime: formatDateTime(booking.holdExpiresAt) })}
      </p>
      {reopened ? (
        <PublicButton href={`/account/bookings/${booking.id}`}>
          {t("continuePayment")}
        </PublicButton>
      ) : isError ? (
        <div className="space-y-3">
          <p role="alert">{t("paymentCreateFailed")}</p>
          <div className="flex flex-wrap gap-2">
            <PublicButton type="button" onClick={() => mutate(paymentChoice)}>
              {t("retryPayment")}
            </PublicButton>
            <PublicButton
              href={`/account/bookings/${booking.id}`}
              variant="outline"
            >
              {t("seeBooking")}
            </PublicButton>
          </div>
        </div>
      ) : (
        <p role="status">{t("paymentCreating")}</p>
      )}
    </div>
  );
}

export function CustomerBookingCreated({
  booking,
  paymentChoice,
  reopened,
  userId,
}: {
  booking: CustomerBookingCreationSummary;
  paymentChoice: CustomerBookingPaymentChoice;
  reopened: boolean;
  userId: string;
}) {
  const t = useTranslations("publicSite.booking");

  if (booking.status === "pending") {
    return (
      <CreateBookingPayment
        booking={booking}
        paymentChoice={paymentChoice}
        reopened={reopened}
        userId={userId}
      />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="h4" role="status">
        {t(
          booking.status === "cancelled"
            ? "bookingExpired"
            : "bookingConfirmed",
        )}
      </h1>
      <p>{t("bookingCode", { code: booking.code })}</p>
      <PublicButton href={`/account/bookings/${booking.id}`}>
        {t("seeBooking")}
      </PublicButton>
    </div>
  );
}
