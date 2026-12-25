"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { HttpError } from "@/lib/http";
import { DepartureChangeQuote } from "./departure-change-quote";
import { formatDateOnly } from "@/lib/format-date-time";
import {
  useResolveBookingCustomerRequest,
  type BookingReader,
} from "../bookings.queries";
import {
  resolveBookingRequestSchema,
  type BookingCustomerRequest,
  type ResolveBookingRequestInput,
} from "../bookings.schema";

export function BookingCustomerRequestPanel({
  bookingId,
  request,
  reader,
  locale,
  canCancel,
  canChangeDeparture,
  paidVnd,
}: {
  bookingId: string;
  request: BookingCustomerRequest;
  reader: BookingReader;
  locale: string;
  canCancel: boolean;
  canChangeDeparture: boolean;
  paidVnd?: number;
}) {
  const t = useTranslations("dashboard.booking.requests");
  const customer = useTranslations("customerBookings");
  const reasonId = useId();
  const [reviewing, setReviewing] = useState(false);
  const [reason, setReason] = useState("");
  const resolve = useResolveBookingCustomerRequest(
    reader,
    locale,
    bookingId,
    request.id,
    request.type,
  );
  const isCancellation = request.type === "cancellation";
  const canResolve = isCancellation ? canCancel : canChangeDeparture;
  const error =
    resolve.error instanceof HttpError ? resolve.error.message : undefined;
  const needsNewQuote = error === "BOOKING_DEPARTURE_PRICE_CHANGED";
  const departureUnavailable =
    error === "BOOKING_CAPACITY_EXCEEDED" ||
    error === "BOOKING_DEPARTURE_UNAVAILABLE";
  const cancellationReason =
    request.reason === "customer_requested" ||
    request.reason === "duplicate" ||
    request.reason === "other"
      ? customer(`cancellation.reasons.${request.reason}`)
      : request.reason;

  function submit(decision: ResolveBookingRequestInput["decision"]) {
    const input = resolveBookingRequestSchema.safeParse({ decision, reason });

    if (input.success && !resolve.isPending) {
      resolve.mutate(input.data);
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {customer(`requests.${request.type}`)}
        </h3>
        <p>{customer(`requests.status.${request.status}`)}</p>
      </div>
      {isCancellation ? (
        <p className="whitespace-pre-wrap wrap-anywhere">
          {cancellationReason}
        </p>
      ) : (
        <DepartureChangeQuote
          departureDate={request.proposedDepartureDate}
          totalVnd={request.proposedTotalVnd}
          priceDifferenceVnd={request.priceDifferenceVnd}
        />
      )}
      {request.resolutionReason && (
        <p className="whitespace-pre-wrap wrap-anywhere">
          {request.resolutionReason}
        </p>
      )}
      {request.status === "pending" && !request.preserved && (
        <p className="text-muted-foreground">
          {t("expires", { date: formatDateOnly(request.expiresOn) })}
        </p>
      )}
      {request.type === "cancellation" &&
        paidVnd !== 0 &&
        (request.status === "pending" || request.status === "approved") && (
          <p>{t("refund")}</p>
        )}
      {request.status === "pending" && canResolve && !reviewing && (
        <Button
          variant="outline"
          type="button"
          onClick={() => setReviewing(true)}
        >
          {t("review")}
        </Button>
      )}
      {request.status === "pending" && canResolve && reviewing && (
        <>
          <Field>
            <FieldLabel htmlFor={reasonId}>
              {t("reason")}{" "}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </FieldLabel>
            <Textarea
              id={reasonId}
              value={reason}
              required
              maxLength={5000}
              onChange={(event) => setReason(event.target.value)}
              disabled={resolve.isPending}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={resolve.isPending}
              onClick={() => {
                setReason("");
                resolve.reset();
                setReviewing(false);
              }}
            >
              {t("cancelReview")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!reason.trim() || resolve.isPending}
              onClick={() => submit("rejected")}
            >
              {t("reject")}
            </Button>
            <Button
              type="button"
              variant={isCancellation ? "destructive" : "default"}
              disabled={!reason.trim() || resolve.isPending || needsNewQuote}
              onClick={() => submit("approved")}
            >
              {t(
                isCancellation
                  ? "approveCancellation"
                  : "approveDepartureChange",
              )}
            </Button>
          </div>
        </>
      )}
      {resolve.isError && (
        <p role="alert" className="text-destructive">
          {t(
            needsNewQuote
              ? "priceChanged"
              : departureUnavailable
                ? "departureUnavailable"
                : "error",
          )}
        </p>
      )}
    </div>
  );
}
