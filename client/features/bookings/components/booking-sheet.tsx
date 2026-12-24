"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/shared/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { DepartureMeetingDetails } from "@/features/departure-operations/components/departure-meeting-details";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  useBooking,
  useBookingDepartures,
  useCreateBooking,
  useCheckBookingDuplicates,
  type BookingReader,
} from "../bookings.queries";
import type { Booking, WriteBooking } from "../bookings.schema";
import { BookingCreator, type CreatorAccess } from "./booking-creator";
import { BookingEditForm } from "./booking-edit-form";
import { BookingBalanceNotice } from "./booking-balance-notice";
import {
  BookingPriceAdjustment,
  canAdjustBookingPrice,
} from "./booking-price-adjustment";
import { BookingConfirmation } from "./booking-confirmation";
import { BookingCancellation } from "./booking-cancellation";
import { BookingCustomerRequestPanel } from "./booking-customer-request";
import { BookingInquiryLink } from "./booking-inquiry-link";
import { Button } from "@/components/ui/button";
import { BookingForm } from "./booking-form";
import { BookingPassengers } from "./booking-passengers";
import { BookingPayments, canReadBookingPayments } from "./booking-payments";
import { BookingHistory } from "./booking-history";

export function BookingStatusBadge({
  status,
  holdExpiresAt,
  now,
}: {
  status: Booking["status"];
  holdExpiresAt?: string;
  now?: number;
}) {
  const t = useTranslations("dashboard.booking");
  const client = useQueryClient();
  const currentTime = useNow({ updateInterval: 1000 });
  const remaining = holdExpiresAt
    ? Date.parse(holdExpiresAt) - (now ?? currentTime.getTime())
    : undefined;
  const expired =
    status === "pending" && remaining !== undefined && remaining <= 0;

  useEffect(() => {
    if (!expired) {
      return;
    }

    void Promise.all([
      client.invalidateQueries({ queryKey: ["bookings"] }),
      client.invalidateQueries({ queryKey: ["booking"] }),
      client.invalidateQueries({ queryKey: ["booking-history"] }),
      client.invalidateQueries({ queryKey: ["booking-departures"] }),
      client.invalidateQueries({ queryKey: ["departures"] }),
      client.invalidateQueries({ queryKey: ["overview"] }),
      client.invalidateQueries({ queryKey: ["inquiry-bookings"] }),
      client.invalidateQueries({ queryKey: ["booking-count-options"] }),
      client.invalidateQueries({
        queryKey: ["booking-change-departure-options"],
      }),
    ]);
  }, [client, expired]);

  return (
    <StatusBadge
      tone={
        status === "confirmed"
          ? "success"
          : status === "pending"
            ? "warning"
            : "error"
      }
    >
      {t(status)}
    </StatusBadge>
  );
}

const errorMessages: Record<string, string> = {
  BOOKING_ADJUSTMENT_INVALID: "adjustmentInvalid",
  BOOKING_INQUIRY_UNAVAILABLE: "inquiryUnavailable",
  BOOKING_CONTACT_REQUIRED: "contactRequired",
  BOOKING_DEPARTURE_UNAVAILABLE: "departureUnavailable",
  BOOKING_CAPACITY_EXCEEDED: "capacityExceeded",
  BOOKING_PRICE_UNAVAILABLE: "priceUnavailable",
  BOOKING_HOLD_INVALID: "holdInvalid",
  BOOKING_INVALID_INPUT: "invalid",
  BOOKING_CONFIRM_FORBIDDEN: "confirmUnavailable",
  BOOKING_PASSENGERS_INVALID: "passengersInvalid",
  IDEMPOTENCY_CONFLICT: "createConflict",
  IDEMPOTENCY_IN_PROGRESS: "createPending",
};

type BookingEditPermissions = {
  canUpdate?: boolean;
  canConfirm: boolean;
  canAdjustPrice?: boolean;
  canCancel?: boolean;
  canChangeDeparture?: boolean;
};

export function bookingActions(
  booking: Booking,
  permissions: BookingEditPermissions,
  now: Date,
) {
  const actions: { id: string; label: string }[] = [];

  if (booking.departureOperationStatus === "cancelled") {
    if (
      booking.status === "confirmed" &&
      permissions.canChangeDeparture &&
      booking.customerRequest?.status !== "pending"
    ) {
      actions.push({ id: "edit", label: "replaceDeparture" });
    }

    if (
      booking.status !== "cancelled" &&
      permissions.canCancel &&
      booking.customerRequest?.status !== "pending"
    ) {
      actions.push({ id: "cancel", label: "cancelBooking" });
    }

    return actions;
  }

  if (!canAdjustBookingPrice(booking, now.getTime())) {
    return actions;
  }

  const hasDeparted =
    booking.departureOperationStatus === "completed" ||
    booking.departureOperationStatus === "departed";

  if (
    !hasDeparted &&
    (permissions.canUpdate || permissions.canChangeDeparture)
  ) {
    actions.push({ id: "edit", label: "edit" });
  }
  if (!hasDeparted && permissions.canUpdate) {
    actions.push({ id: "passengers", label: "passengers" });
  }
  if (permissions.canAdjustPrice) {
    actions.push({ id: "adjust-price", label: "adjustPrice" });
  }
  if (!hasDeparted && permissions.canConfirm && booking.status === "pending") {
    actions.push({ id: "confirm", label: "confirmBooking" });
  }
  if (
    !hasDeparted &&
    permissions.canCancel &&
    booking.customerRequest?.status !== "pending"
  ) {
    actions.push({ id: "cancel", label: "cancelBooking" });
  }

  return actions;
}

export function BookingSheet({
  permissions = [],
  id,
  canConfirm,
  reader,
  locale,
  onClose,
  onCreated,
  initialValues,
  tourSlug,
  creatorAccess,
  canReadInquiry = false,
  canReadCustomers = false,
  canUpdate = false,
  canAdjustPrice = false,
  canCancel = false,
  canChangeDeparture = false,
  mode,
}: BookingEditPermissions & {
  permissions?: string[];
  id?: string;
  initialValues?: Partial<WriteBooking>;
  tourSlug?: string;
  creatorAccess?: CreatorAccess;
  canReadInquiry?: boolean;
  canReadCustomers?: boolean;
  mode?: string | null;
  reader: BookingReader;
  locale: string;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
}) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();
  const [holdRejected, setHoldRejected] = useState(false);
  const { container } = useDashboardLayout();
  const detail = useBooking(reader, locale, id);
  const departures = useBookingDepartures(reader, locale, !id);
  const save = useCreateBooking(reader, locale);
  const duplicates = useCheckBookingDuplicates();
  const canReadPayments = canReadBookingPayments(permissions);
  const record =
    !canReadPayments && detail.data
      ? {
          ...detail.data,
          paidVnd: undefined,
          refundedVnd: undefined,
          retainedVnd: undefined,
          remainingVnd: undefined,
          refundableVnd: undefined,
          paymentStatus: undefined,
          refundStatus: undefined,
        }
      : detail.data;
  const now = useNow({ updateInterval: 1000 });
  const action =
    record &&
    bookingActions(
      record,
      { canUpdate, canConfirm, canCancel, canAdjustPrice, canChangeDeparture },
      now,
    ).find((item) => item.id === mode);
  const [updating, setUpdating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [warning, setWarning] = useState<{
    input: WriteBooking;
    codes: string[];
  }>();
  const [approved, setApproved] = useState<{
    fingerprint: string;
    input: WriteBooking;
  }>();

  function close() {
    if (!id) {
      save.discardKey();
    }

    onClose();
  }

  function create(input: WriteBooking) {
    setHoldRejected(false);
    save.mutate(input, {
      onSuccess: onCreated,
      onError: (cause) => {
        const message =
          cause instanceof HttpError
            ? (errorMessages[cause.message] ?? "saveError")
            : "saveError";

        if (message === "holdInvalid") {
          setHoldRejected(true);

          return;
        }

        toast.add({ type: "error", title: t(message) });
      },
    });
  }

  async function submit(input: WriteBooking) {
    const fingerprint = JSON.stringify(input);

    if (approved?.fingerprint === fingerprint) {
      create(approved.input);

      return;
    }

    setChecking(true);
    setWarning(undefined);
    setHoldRejected(false);

    try {
      const matches = await duplicates.mutateAsync(input);

      if (matches.length) {
        setWarning({ input, codes: matches.map(({ code }) => code) });
      } else {
        setApproved({ fingerprint, input });
        create(input);
      }
    } catch {
      toast.add({ type: "error", title: t("duplicateCheckError") });
    } finally {
      setChecking(false);
    }
  }

  const detailStatus = (
    <>
      {detail.isPending && <p role="status">{t("loading")}</p>}
      {detail.isError && (
        <PageError
          status={
            detail.error instanceof HttpError ? detail.error.status : undefined
          }
          onRetry={() => detail.refetch()}
          retrying={detail.isFetching}
          className="min-h-56"
        />
      )}
    </>
  );

  if (id && mode === "passengers" && canUpdate) {
    if (!container) {
      return null;
    }

    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !updating) {
            close();
          }
        }}
      >
        <DialogContent
          portalContainer={container}
          showCloseButton={!updating}
          className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1200px,calc(100%-2rem))]"
        >
          <DialogHeader className="shrink-0 flex-row items-baseline gap-2 border-b px-5 py-4 pe-12">
            <DialogTitle className="text-xl font-semibold">
              {t("passengers")}
            </DialogTitle>
            <DialogDescription>{record?.code ?? t("detail")}</DialogDescription>
          </DialogHeader>
          {detailStatus}
          {record && (
            <BookingPassengers
              key={record.id}
              booking={record}
              onClose={close}
              onPendingChange={setUpdating}
              reader={reader}
              locale={locale}
              canUpdate={canUpdate}
            />
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <DashboardSheet
      onClose={close}
      pending={save.isPending || checking || updating}
    >
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle className="text-xl font-semibold">
          {!id
            ? t("add")
            : action
              ? t(action.label)
              : (record?.name ?? t("detail"))}
        </SheetTitle>
        <SheetDescription>
          {id ? (record?.code ?? t("detail")) : t("createDescription")}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-4 px-5 pb-6">
        {id ? (
          <>
            {detailStatus}
            {record && action && (
              <>
                {action.id === "edit" && (
                  <BookingEditForm
                    canUpdate={
                      canUpdate &&
                      record.departureOperationStatus !== "cancelled"
                    }
                    canAdjustPrice={canAdjustPrice}
                    canChangeDeparture={canChangeDeparture}
                    booking={record}
                    reader={reader}
                    locale={locale}
                    onClose={close}
                    pending={updating}
                    onPendingChange={setUpdating}
                  />
                )}
                {action.id === "adjust-price" && (
                  <BookingPriceAdjustment
                    booking={record}
                    onClose={close}
                    onPendingChange={setUpdating}
                    reader={reader}
                    locale={locale}
                    canAdjustPrice={canAdjustPrice}
                  />
                )}
                {action.id === "confirm" && (
                  <BookingConfirmation
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canConfirm={canConfirm}
                  />
                )}
                {action.id === "cancel" && (
                  <BookingCancellation
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canCancel={canCancel}
                  />
                )}
              </>
            )}
            {record && !action && (
              <Tabs defaultValue="overview" className="min-w-0">
                <div className="overflow-x-auto">
                  <TabsList>
                    <TabsTrigger value="overview">{t("overview")}</TabsTrigger>
                    <TabsTrigger value="passengers">
                      {t("passengers")}
                    </TabsTrigger>
                    {canReadPayments && (
                      <TabsTrigger value="payments">
                        {t("paymentStatus")}
                      </TabsTrigger>
                    )}
                    <TabsTrigger value="history">
                      {t("history.title")}
                    </TabsTrigger>
                    {record.customerRequest && (
                      <TabsTrigger value="customer-requests">
                        {t("requests.title")}
                      </TabsTrigger>
                    )}
                  </TabsList>
                </div>
                <TabsContent value="overview" className="grid gap-4">
                  <section className="rounded-lg border p-3">
                    <DepartureMeetingDetails meeting={record.meeting} />
                  </section>
                  <BookingBalanceNotice booking={record} />
                  <BookingInquiryLink
                    inquiryId={record.inquiryId}
                    allowed={canReadInquiry}
                  />
                  <dl className="divide-y rounded-lg border px-3">
                    {[
                      [t("name"), record.name],
                      [t("email"), record.email],
                      [t("phoneNumber"), record.phoneNumber],
                      [t("tour"), record.tourTitle],
                      [t("departure"), record.departureCode],
                      [t("date"), formatDateOnly(record.departureDate)],
                      [
                        t("adultCount"),
                        `${record.adultCount} × ${format.number(record.adultPriceVnd, vndFormatOptions)}`,
                      ],
                      [
                        t("childCount"),
                        `${record.childCount} × ${record.childPriceVnd == null ? t("priceUnset") : format.number(record.childPriceVnd, vndFormatOptions)}`,
                      ],
                      [
                        t("infantCount"),
                        `${record.infantCount} × ${record.infantPriceVnd == null ? t("priceUnset") : format.number(record.infantPriceVnd, vndFormatOptions)}`,
                      ],
                      [
                        t("subtotal"),
                        format.number(
                          record.adultCount * record.adultPriceVnd +
                            record.childCount * (record.childPriceVnd ?? 0) +
                            record.infantCount * (record.infantPriceVnd ?? 0),
                          vndFormatOptions,
                        ),
                      ],
                      [
                        t("discountVnd"),
                        format.number(
                          record.discountVnd ?? 0,
                          vndFormatOptions,
                        ),
                      ],
                      [t("discountReason"), record.discountReason],
                      [
                        t("surchargeVnd"),
                        format.number(
                          record.surchargeVnd ?? 0,
                          vndFormatOptions,
                        ),
                      ],
                      [t("surchargeReason"), record.surchargeReason],
                      [
                        t("total"),
                        format.number(record.totalVnd, vndFormatOptions),
                      ],
                      ...(record.paymentStatus &&
                      record.paidVnd !== undefined &&
                      record.remainingVnd !== undefined
                        ? [
                            [t("paymentStatus"), t(record.paymentStatus)],
                            [
                              t("paidVnd"),
                              format.number(record.paidVnd, vndFormatOptions),
                            ],
                            [
                              t("remainingVnd"),
                              format.number(
                                record.remainingVnd,
                                vndFormatOptions,
                              ),
                            ],
                          ]
                        : []),
                      [
                        t("status"),
                        <BookingStatusBadge
                          key="status"
                          status={record.status}
                          holdExpiresAt={record.holdExpiresAt}
                        />,
                      ],
                      ...(record.holdExpiresAt === record.createdAt
                        ? []
                        : [[t("hold"), formatDateTime(record.holdExpiresAt)]]),
                      [t("note"), record.note],
                      [
                        t("confirmedBy"),
                        record.confirmedBy === "system"
                          ? t("history.system")
                          : record.confirmedBy,
                      ],
                      [
                        t("confirmedAt"),
                        record.confirmedAt
                          ? formatDateTime(record.confirmedAt)
                          : undefined,
                      ],
                      [t("confirmationNote"), record.confirmationNote],
                      [t("createdAt"), formatDateTime(record.createdAt)],
                      [
                        t("createdBy"),
                        creatorAccess && (
                          <BookingCreator
                            key="createdBy"
                            userId={record.createdBy}
                            access={creatorAccess}
                          />
                        ),
                      ],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="grid grid-cols-2 items-start gap-3 py-2.5"
                      >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="whitespace-pre-wrap wrap-anywhere text-end font-medium">
                          {value || "—"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {record.status === "cancelled" && (
                    <BookingCancellation
                      booking={record}
                      reader={reader}
                      locale={locale}
                      canCancel={false}
                    />
                  )}
                </TabsContent>
                <TabsContent value="passengers">
                  <BookingPassengers
                    key={record.id}
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canUpdate={false}
                  />
                </TabsContent>
                {canReadPayments && (
                  <TabsContent value="payments">
                    <BookingPayments
                      actorName={creatorAccess?.actorName}
                      booking={record}
                      reader={reader}
                      permissions={permissions}
                    />
                  </TabsContent>
                )}
                <TabsContent value="history">
                  <BookingHistory
                    id={record.id}
                    reader={reader}
                    locale={locale}
                  />
                </TabsContent>
                {record.customerRequest && (
                  <TabsContent value="customer-requests">
                    <BookingCustomerRequestPanel
                      key={record.customerRequest.id}
                      bookingId={record.id}
                      request={record.customerRequest}
                      canChangeDeparture={
                        canChangeDeparture &&
                        record.departureOperationStatus !== "completed" &&
                        record.departureOperationStatus !== "departed"
                      }
                      reader={reader}
                      locale={locale}
                      canCancel={
                        canCancel &&
                        record.departureOperationStatus !== "completed" &&
                        record.departureOperationStatus !== "departed"
                      }
                      paidVnd={record.paidVnd}
                    />
                  </TabsContent>
                )}
              </Tabs>
            )}
          </>
        ) : (
          <>
            {departures.isPending && <p role="status">{t("loading")}</p>}
            {departures.isError && (
              <PageError
                status={
                  departures.error instanceof HttpError
                    ? departures.error.status
                    : undefined
                }
                onRetry={() => departures.refetch()}
                retrying={departures.isFetching}
                className="min-h-56"
              />
            )}
            {departures.isSuccess && (
              <>
                {!departures.data.length && (
                  <p className="text-sm text-muted-foreground">
                    {t("noDepartures")}
                  </p>
                )}
                <BookingForm
                  canReadCustomers={canReadCustomers}
                  reader={reader}
                  initialValues={initialValues}
                  initialTourSlug={tourSlug}
                  departures={departures.data}
                  canConfirm={canConfirm}
                  pending={save.isPending || checking}
                  blocked={Boolean(warning)}
                  holdRejected={holdRejected}
                  onSave={(input) => {
                    void submit(input);
                  }}
                  onClose={close}
                />
                {warning && (
                  <BookingDuplicateWarning
                    codes={warning.codes}
                    pending={save.isPending}
                    onStop={() => setWarning(undefined)}
                    onContinue={() => {
                      const input = warning.input;

                      save.discardKey();

                      setApproved({
                        fingerprint: JSON.stringify(warning.input),
                        input,
                      });
                      setWarning(undefined);
                      create(input);
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </DashboardSheet>
  );
}

export function BookingDuplicateWarning({
  codes,
  pending,
  onStop,
  onContinue,
}: {
  codes: string[];
  pending: boolean;
  onStop: () => void;
  onContinue: () => void;
}) {
  const t = useTranslations("dashboard.booking");

  return (
    <div role="alert" className="grid gap-3 rounded-lg border p-4">
      <p>{t("duplicateWarning", { codes: codes.join(", ") })}</p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={pending} onClick={onStop}>
          {t("duplicateStop")}
        </Button>
        <Button disabled={pending} onClick={onContinue}>
          {t("duplicateContinue")}
        </Button>
      </div>
    </div>
  );
}
