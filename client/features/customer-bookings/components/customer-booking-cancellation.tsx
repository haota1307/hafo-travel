"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { useId, useMemo, useRef, useState } from "react";
import { useNow, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { PublicButton } from "@/features/public-site/components/public-button";
import { usePublicPortalContainer } from "@/features/public-site/components/public-experience";
import { DepartureChangeQuote } from "@/features/bookings/components/departure-change-quote";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import {
  useCancelCustomerBooking,
  useCustomerBookingRequest,
} from "../customer-bookings.queries";
import {
  CustomerBookingCancellationReasonSchema,
  type CustomerBookingDetail,
} from "../customer-bookings.schema";

const bookingDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function CustomerBookingCancellation({
  booking,
  userId,
}: {
  booking: CustomerBookingDetail;
  userId: string;
}) {
  const t = useTranslations("customerBookings.cancellation");
  const requests = useTranslations("customerBookings.requests");
  const portalContainer = usePublicPortalContainer();
  const now = useNow({ updateInterval: 1000 });
  const reasonId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const reasons = useMemo(
    () =>
      CustomerBookingCancellationReasonSchema.options.map((value) => ({
        value,
        label: t(`reasons.${value}`),
      })),
    [t],
  );
  const cancellation = useCancelCustomerBooking(userId, booking.id);
  const request = useCustomerBookingRequest(userId, booking.id);
  const customerRequest = booking.customerRequest;
  const requestPending = customerRequest?.status === "pending";
  const affected = !!booking.departureCancellation;
  const action = requests(
    affected && booking.paidVnd > booking.refundedVnd ? "fullRefund" : "action",
  );
  const canRequest =
    booking.canRequestCancellation &&
    !requestPending &&
    (affected || booking.departureDate > bookingDate.format(now));
  const canCancel =
    !requestPending &&
    booking.status === "pending" &&
    booking.paidVnd === 0 &&
    booking.totalVnd > 0 &&
    booking.holdExpiresAt !== undefined &&
    Date.parse(booking.holdExpiresAt) > now.getTime() &&
    booking.departureDate > bookingDate.format(now);
  const available = canCancel || canRequest;
  const error = canRequest ? request.error : cancellation.error;
  const isPending = cancellation.isPending || request.isPending;
  const conflict = error instanceof HttpError && error.status === 409;

  const { leave, dialog } = useDiscardChanges(
    open && !cancellation.isSuccess && !requestPending && Boolean(reason),
  );

  function changeOpen(nextOpen: boolean) {
    if (isPending) {
      return;
    }

    if (!nextOpen) {
      leave(() => setOpen(false));

      return;
    }

    setOpen(true);
    setReason("");
    cancellation.reset();
    request.reset();
  }

  if (!affected && !available && !customerRequest && !open) {
    return null;
  }

  return (
    <>
      {affected && (
        <section
          id={"cancelled-" + booking.departureId}
          className="grid scroll-mt-28 gap-2 rounded-lg border p-4"
        >
          <h2 className="font-semibold">{requests("cancelledDeparture")}</h2>
          <p>{booking.departureCancellation}</p>
          {booking.rebookRequired ? (
            <p>{requests("rebook")}</p>
          ) : (
            booking.status !== "cancelled" && (
              <p>{requests("choiceDescription")}</p>
            )
          )}
        </section>
      )}
      {customerRequest && (
        <section className="grid gap-3 rounded-lg border p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{requests(customerRequest.type)}</h2>
            <Badge variant="outline">
              {requests(`status.${customerRequest.status}`)}
            </Badge>
          </div>
          {customerRequest.type === "departure_change" && (
            <DepartureChangeQuote
              departureDate={customerRequest.proposedDepartureDate}
              totalVnd={customerRequest.proposedTotalVnd}
              priceDifferenceVnd={customerRequest.priceDifferenceVnd}
            />
          )}
          {customerRequest.resolutionReason && (
            <p className="whitespace-pre-wrap wrap-anywhere">
              {customerRequest.resolutionReason}
            </p>
          )}
          {customerRequest.status === "expired" && (
            <p>{requests("expiredSupport")}</p>
          )}
          {customerRequest.type === "cancellation" &&
            customerRequest.status === "approved" &&
            booking.paidVnd > 0 && <p>{requests("refundSupport")}</p>}
          {requestPending && (
            <>
              {!customerRequest.preserved && (
                <p>
                  {requests("expires", {
                    date: formatDateOnly(customerRequest.expiresOn),
                  })}
                </p>
              )}
              <p>{requests("locked")}</p>
              {request.isError && (
                <p role="alert" className="text-destructive">
                  {requests("error")}
                </p>
              )}
              <PublicButton
                type="button"
                variant="outline"
                withArrow={false}
                disabled={isPending}
                onClick={() =>
                  request.mutate({ requestId: customerRequest.id })
                }
              >
                {requests("withdraw")}
              </PublicButton>
            </>
          )}
        </section>
      )}
      {canCancel && <p className="text-sm">{requests("cancelToRebook")}</p>}
      {(available || open) && !requestPending && !cancellation.isSuccess && (
        <Dialog open={open} onOpenChange={changeOpen}>
          <DialogTrigger
            render={
              <PublicButton
                type="button"
                variant={canRequest ? "outline" : "destructive"}
                withArrow={false}
              />
            }
          >
            {canRequest ? action : t("action")}
          </DialogTrigger>
          <DialogContent
            ref={dialogRef}
            portalContainer={portalContainer}
            showCloseButton={false}
          >
            {dialog}
            <DialogTitle>{canRequest ? action : t("title")}</DialogTitle>
            <DialogDescription>
              {affected
                ? requests("confirmChoice")
                : canRequest
                  ? requests("description")
                  : t("description")}
            </DialogDescription>
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();

                const input = CustomerBookingCancellationReasonSchema.safeParse(
                  affected ? "customer_requested" : reason,
                );

                if (input.success && available && !conflict && !isPending) {
                  if (canRequest) {
                    request.mutate(
                      { reason: input.data },
                      {
                        onSuccess: () => {
                          setOpen(false);
                          setReason("");
                        },
                      },
                    );
                  } else {
                    cancellation.mutate(input.data);
                  }
                }
              }}
            >
              {!affected && (
                <Field>
                  <FieldLabel htmlFor={reasonId}>{t("reason")}</FieldLabel>
                  <Combobox
                    name="reason"
                    items={reasons}
                    value={
                      reasons.find(({ value }) => value === reason) ?? null
                    }
                    onValueChange={(option) => setReason(option?.value ?? "")}
                    isItemEqualToValue={(item, value) =>
                      item?.value === value?.value
                    }
                    disabled={isPending}
                    required
                  >
                    <ComboboxTrigger
                      id={reasonId}
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full min-w-0 justify-between border-input bg-transparent font-normal"
                        />
                      }
                    >
                      <span className="truncate">
                        <ComboboxValue placeholder={t("selectReason")} />
                      </span>
                    </ComboboxTrigger>
                    <ComboboxContent
                      portalContainer={dialogRef}
                      className="min-w-(--anchor-width)"
                    >
                      <ComboboxList>
                        {(option: (typeof reasons)[number]) => (
                          <ComboboxItem key={option.value} value={option}>
                            {option.label}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                </Field>
              )}
              {(!available || error) && (
                <p role="alert" className="text-destructive">
                  {canRequest
                    ? requests("error")
                    : t(!available || conflict ? "unavailable" : "error")}
                </p>
              )}
              <DialogFooter>
                <PublicButton
                  type="button"
                  variant="outline"
                  withArrow={false}
                  disabled={isPending}
                  onClick={() => changeOpen(false)}
                >
                  {t("keep")}
                </PublicButton>
                <PublicButton
                  type="submit"
                  variant="destructive"
                  withArrow={false}
                  disabled={
                    (!affected && !reason) ||
                    !available ||
                    conflict ||
                    isPending
                  }
                >
                  {canRequest
                    ? requests(isPending ? "sending" : "send")
                    : t(isPending ? "pending" : "confirm")}
                </PublicButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
