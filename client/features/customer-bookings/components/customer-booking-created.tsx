"use client";

import { useTranslations } from "next-intl";
import { PublicButton } from "@/features/public-site/components/public-button";
import { formatDateTime } from "@/lib/format-date-time";
import {
  useCurrentCustomerBookingPayment,
  useRetryCheckout,
} from "../customer-bookings.queries";
import type { CustomerBookingCreationSummary } from "../customer-bookings.schema";
import { CustomerBookingTransferReview } from "./customer-booking-transfer-review";
import { CustomerBookingPaymentTracker } from "./customer-booking-payment";

function HeldBookingPayment({
  booking,
  reopened,
  userId,
}: {
  booking: CustomerBookingCreationSummary;
  reopened: boolean;
  userId: string;
}) {
  const t = useTranslations("publicSite.booking");
  const retry = useRetryCheckout(userId, booking.id);
  const { data, isError, refetch } = useCurrentCustomerBookingPayment(
    userId,
    booking.id,
  );

  if (data?.payment) {
    return (
      <CustomerBookingPaymentTracker
        initialPayment={{ ...data, payment: data.payment }}
        userId={userId}
      />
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
      {data?.transferNeedsReview ? (
        <CustomerBookingTransferReview code={booking.code} />
      ) : data?.paymentNotice ? (
        <>
          <p role="status">{t(data.paymentNotice)}</p>
          <PublicButton href={`/account/bookings/${booking.id}`}>
            {t("seeBooking")}
          </PublicButton>
        </>
      ) : data && !data.paymentCreating ? (
        <PublicButton href={`/account/bookings/${booking.id}`}>
          {t("continuePayment")}
        </PublicButton>
      ) : (
        <div className="space-y-3">
          {isError || retry.isError ? (
            <p role="alert">{t("paymentCreateFailed")}</p>
          ) : (
            <p role="status">{t("paymentCreating")}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {(data?.paymentCreating || isError) && (
              <PublicButton
                type="button"
                disabled={retry.isPending}
                onClick={() =>
                  data?.paymentCreating ? retry.mutate() : void refetch()
                }
              >
                {t("retryPayment")}
              </PublicButton>
            )}
            <PublicButton
              href={`/account/bookings/${booking.id}`}
              variant="outline"
            >
              {t("seeBooking")}
            </PublicButton>
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerBookingCreated({
  booking,
  reopened,
  userId,
}: {
  booking: CustomerBookingCreationSummary;
  reopened: boolean;
  userId: string;
}) {
  const t = useTranslations("publicSite.booking");

  if (booking.status === "pending") {
    return (
      <HeldBookingPayment
        booking={booking}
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
