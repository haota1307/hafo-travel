"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { useId, useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { DepartureChangeQuote } from "@/features/bookings/components/departure-change-quote";
import { PublicButton } from "@/features/public-site/components/public-button";
import { usePublicPortalContainer } from "@/features/public-site/components/public-experience";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  useCustomerBookingRequest,
  useCustomerDepartureChangeOptions,
} from "../customer-bookings.queries";
import type {
  CustomerBookingDetail,
  CustomerDepartureChangeOption,
} from "../customer-bookings.schema";

const bookingDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function CustomerBookingDepartureChange({
  booking,
  userId,
}: {
  booking: CustomerBookingDetail;
  userId: string;
}) {
  const t = useTranslations("customerBookings.requests");
  const format = useFormatter();
  const now = useNow({ updateInterval: 1000 });
  const portalContainer = usePublicPortalContainer();
  const departureId = useId();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<CustomerDepartureChangeOption>();
  const canRequest =
    booking.canRequestDepartureChange === true &&
    booking.customerRequest?.status !== "pending" &&
    (!!booking.departureCancellation ||
      booking.departureDate > bookingDate.format(now));
  const options = useCustomerDepartureChangeOptions(
    userId,
    booking.id,
    open && canRequest,
  );
  const request = useCustomerBookingRequest(userId, booking.id);
  const departures = options.data?.items ?? [];
  const conflict =
    request.error instanceof HttpError && request.error.status === 409;
  const disabled = request.isPending || options.isFetching;

  const { leave, dialog } = useDiscardChanges(open && Boolean(selection));

  function changeOpen(nextOpen: boolean) {
    if (request.isPending) {
      return;
    }

    if (!nextOpen) {
      leave(() => setOpen(false));

      return;
    }

    setOpen(true);
    setSelection(undefined);
    request.reset();
  }

  if (!canRequest && !open) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {canRequest && (
        <DialogTrigger
          render={
            <PublicButton type="button" variant="outline" withArrow={false} />
          }
        >
          {t("changeAction")}
        </DialogTrigger>
      )}
      <DialogContent portalContainer={portalContainer}>
        {dialog}
        <DialogTitle>{t("changeAction")}</DialogTitle>
        <DialogDescription>
          {t(
            booking.departureCancellation
              ? "choiceDescription"
              : "changeDescription",
          )}
        </DialogDescription>
        {!canRequest ? (
          <p role="alert" className="text-destructive">
            {t("error")}
          </p>
        ) : options.isPending ? (
          <p role="status">{t("changeLoading")}</p>
        ) : options.isError ? (
          <div className="grid gap-2">
            <p role="alert" className="text-destructive">
              {t("changeError")}
            </p>
            <PublicButton
              type="button"
              variant="outline"
              withArrow={false}
              onClick={() => void options.refetch()}
            >
              {t("changeRetry")}
            </PublicButton>
          </div>
        ) : !departures.length ? (
          <p role="status">{t("changeEmpty")}</p>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();

              if (selection && !disabled) {
                request.mutate(selection, {
                  onSuccess: () => {
                    setOpen(false);
                    setSelection(undefined);
                  },
                  onError: (error) => {
                    if (error instanceof HttpError && error.status === 409) {
                      setSelection(undefined);
                    }
                  },
                });
              }
            }}
          >
            <Field>
              <FieldLabel htmlFor={departureId}>
                {t("proposedDeparture")}
              </FieldLabel>
              <NativeSelect
                id={departureId}
                className="w-full"
                value={selection?.departureId ?? ""}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelection(
                    departures.find((item) => item.departureId === id),
                  );
                  request.reset();
                }}
                disabled={disabled}
                required
              >
                <NativeSelectOption value="" disabled>
                  {t("changeSelect")}
                </NativeSelectOption>
                {departures.map((item) => (
                  <NativeSelectOption
                    key={item.departureId}
                    value={item.departureId}
                  >
                    {formatDateOnly(item.departureDate)} ·{" "}
                    {format.number(item.totalVnd, vndFormatOptions)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            {selection && (
              <DepartureChangeQuote
                departureDate={selection.departureDate}
                totalVnd={selection.totalVnd}
                priceDifferenceVnd={selection.priceDifferenceVnd}
              />
            )}
            {request.isError && (
              <p role="alert" className="text-destructive">
                {t(conflict ? "changeUnavailable" : "error")}
              </p>
            )}
            <DialogFooter>
              <PublicButton
                type="submit"
                withArrow={false}
                disabled={disabled || !selection}
              >
                {t(request.isPending ? "sending" : "send")}
              </PublicButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
