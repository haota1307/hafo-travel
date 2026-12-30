"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState } from "react";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { getPagePermissions } from "@/features/dashboard/page-permissions";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { CreatePayment } from "@/features/payments/components/create-payment";
import { PaymentSheet } from "@/features/payments/components/payment-sheet";
import { useBookingPayments } from "@/features/payments/payments.queries";
import { BookingRefundHistory } from "@/features/refunds/components/booking-refund-history";
import { CreateRefund } from "@/features/refunds/components/create-refund";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import { isBookingPaymentOverdue } from "../booking-payment-deadline";
import type { BookingReader } from "../bookings.queries";
import type { Booking } from "../bookings.schema";
import { BookingBalanceNotice } from "./booking-balance-notice";

export function canReadBookingPayments(permissions: string[]) {
  return (
    getPagePermissions("bookings", permissions).canView &&
    getPagePermissions("payments", permissions).canView
  );
}

export function BookingPayments({
  paymentBlocked,
  actorName,
  booking,
  reader,
  permissions,
}: {
  paymentBlocked?: boolean;
  actorName?: string;
  booking: Booking;
  reader: BookingReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.payment");
  const labels = useTranslations("dashboard.booking");
  const refundLabels = useTranslations("dashboard.refund");
  const format = useFormatter();
  const now = useNow({ updateInterval: 1000 });
  const [paymentId, setPaymentId] = useState<string>();
  const [page, setPage] = useState(1);
  const [refundOpen, setRefundOpen] = useState(false);
  const allowed = canReadBookingPayments(permissions);
  const refundAccess = usePagePermissions("refunds", permissions);
  const payments = useBookingPayments(reader, booking.id, page, allowed);

  if (
    !allowed ||
    booking.paidVnd === undefined ||
    booking.refundedVnd === undefined ||
    booking.retainedVnd === undefined ||
    booking.remainingVnd === undefined ||
    booking.refundableVnd === undefined
  ) {
    return null;
  }

  const amounts = {
    totalVnd: booking.totalVnd,
    paidVnd: booking.paidVnd,
    refundedVnd: booking.refundedVnd,
    retainedVnd: booking.retainedVnd,
    remainingVnd: booking.remainingVnd,
    refundableVnd: booking.refundableVnd,
  };
  const collectible =
    !paymentBlocked &&
    booking.remainingVnd > 0 &&
    (booking.status === "confirmed" ||
      (booking.status === "pending" &&
        Date.parse(booking.holdExpiresAt) > now.getTime()));

  return (
    <section className="grid gap-4">
      <BookingBalanceNotice booking={booking} />
      {isBookingPaymentOverdue(booking, now) && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {labels("paymentOverdue")}
        </p>
      )}
      <dl className="grid gap-2 rounded-lg border p-4">
        {booking.paymentStatus && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{labels("paymentStatus")}</dt>
            <dd className="font-semibold">{labels(booking.paymentStatus)}</dd>
          </div>
        )}
        {booking.refundStatus && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">
              {refundLabels("refundStatus")}
            </dt>
            <dd className="font-semibold">
              {refundLabels(booking.refundStatus)}
            </dd>
          </div>
        )}
        {(
          [
            "totalVnd",
            "paidVnd",
            "refundedVnd",
            "retainedVnd",
            "remainingVnd",
            "refundableVnd",
          ] as const
        ).map((key) => (
          <div
            key={key}
            className="flex items-center justify-between gap-2 last:border-t last:pt-2"
          >
            <dt className="text-muted-foreground">{t(key)}</dt>
            <dd className="font-semibold tabular-nums">
              {format.number(amounts[key], vndFormatOptions)}
            </dd>
          </div>
        ))}
      </dl>
      {refundAccess.canCreate && booking.refundableVnd > 0 && (
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setRefundOpen(true)}
          >
            {refundLabels("create")}
          </Button>
        </div>
      )}
      {refundOpen && refundAccess.canCreate && (
        <CreateRefund
          reader={reader}
          booking={booking}
          onClose={() => setRefundOpen(false)}
        />
      )}
      {refundAccess.canView && (
        <BookingRefundHistory
          actorName={actorName}
          reader={reader}
          bookingId={booking.id}
          permissions={permissions}
        />
      )}
      {collectible && (
        <CreatePayment
          permissions={permissions}
          reader={reader}
          bookingId={booking.id}
          onCreated={(payment) => {
            setPage(1);
            setPaymentId(payment.paymentId);
          }}
        />
      )}
      {payments.isPending && <p role="status">{t("loading")}</p>}
      {payments.isError && (
        <PageError
          status={
            payments.error instanceof HttpError
              ? payments.error.status
              : undefined
          }
          onRetry={() => payments.refetch()}
          retrying={payments.isFetching}
        />
      )}
      {payments.isSuccess && (
        <>
          {!payments.data.total && (
            <p className="text-muted-foreground">{t("emptyRequests")}</p>
          )}
          {payments.data.payments.map((payment) => (
            <button
              className="group grid gap-1 rounded-lg border p-3 text-start hover:bg-muted"
              type="button"
              key={payment.paymentId}
              onClick={() => setPaymentId(payment.paymentId)}
            >
              <span className="flex flex-wrap justify-between gap-2 font-medium">
                <span className="group-hover:text-table-action group-focus-visible:text-table-action">
                  {payment.paymentCode}
                </span>
                <span>{format.number(payment.amount, vndFormatOptions)}</span>
              </span>
              <span className="flex flex-wrap justify-between gap-2 text-muted-foreground">
                <span>{formatDateTime(payment.createdAt)}</span>
                <span>{t(payment.status)}</span>
              </span>
            </button>
          ))}
          {payments.data.total > 10 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {labels("previous")}
              </Button>
              <Button
                variant="outline"
                disabled={page * 10 >= payments.data.total}
                onClick={() => setPage(page + 1)}
              >
                {labels("next")}
              </Button>
            </div>
          )}
        </>
      )}
      {paymentId && (
        <PaymentSheet
          onReissued={(id) => {
            setPage(1);
            setPaymentId(id);
          }}
          permissions={permissions}
          reader={reader}
          kind="requests"
          id={paymentId}
          onClose={() => setPaymentId(undefined)}
        />
      )}
    </section>
  );
}
