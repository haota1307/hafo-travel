"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DetailList,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/shared/status-badge";
import { DepartureMeetingDetails } from "@/features/departure-operations/components/departure-meeting-details";
import { PassengerProgress } from "@/features/departure-operations/components/passenger-status";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { useOperationProgress } from "@/features/sagas/sagas.queries";
import { OperationProgress } from "@/features/sagas/components/operation-progress";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { HttpError } from "@/lib/http";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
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
  const actions: {
    id: "edit" | "passengers" | "adjust-price" | "confirm" | "cancel";
    label: string;
  }[] = [];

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

export function bookingSections(booking: Booking, canReadPayments: boolean) {
  return [
    { id: "passenger-list", label: "passengers" },
    ...(canReadPayments
      ? ([{ id: "payments", label: "paymentStatus" }] as const)
      : []),
    { id: "history", label: "history.title" },
    ...(booking.customerRequest
      ? ([{ id: "customer-requests", label: "requests.title" }] as const)
      : []),
  ] as const;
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
  requestId,
  mode,
  onAction,
}: BookingEditPermissions & {
  permissions?: string[];
  id?: string;
  initialValues?: Partial<WriteBooking>;
  tourSlug?: string;
  creatorAccess?: CreatorAccess;
  canReadInquiry?: boolean;
  canReadCustomers?: boolean;
  requestId?: string;
  mode?: string | null;
  onAction?: (mode: string) => void;
  reader: BookingReader;
  locale: string;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
}) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();
  const [holdRejected, setHoldRejected] = useState(false);
  const detail = useBooking(reader, locale, id);
  const departures = useBookingDepartures(reader, locale, !id);
  const save = useCreateBooking(reader, locale);
  const duplicates = useCheckBookingDuplicates();
  const canReadPayments = canReadBookingPayments(permissions);
  const canViewDeparture = usePagePermissions(
    "departures",
    permissions,
  ).canViewDetails;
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
  const progress = useOperationProgress(
    "bookings",
    record?.id,
    reader,
    permissions,
  );

  const selectedRequest =
    requestId && requestId !== record?.customerRequest?.id
      ? record?.requestHistory?.items.find(({ id }) => id === requestId)
      : record?.customerRequest;
  const now = useNow({ updateInterval: 1000 });
  const actions = record
    ? bookingActions(
        record,
        {
          canUpdate,
          canConfirm,
          canCancel,
          canAdjustPrice,
          canChangeDeparture,
        },
        now,
      )
    : [];
  const action = actions.find((item) => item.id === mode);
  const editAction = actions.find((item) => item.id === "edit");
  const passengerEditAction = actions.find((item) => item.id === "passengers");
  const cancelAction = actions.find((item) => item.id === "cancel");
  const section = record
    ? bookingSections(record, canReadPayments).find((item) => item.id === mode)
    : undefined;
  const showOverview = !action && !section;
  const isPassengerList = section?.id === "passenger-list";
  const isEditingPassengers = action?.id === "passengers";
  const showPassengers = isPassengerList || isEditingPassengers;
  const sheetTitle = showPassengers
    ? "passengers"
    : (section?.id ?? (action && action.id !== "edit" ? action.id : "detail"));
  const nav = useTranslations("dashboard.nav");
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

  function backToDetail() {
    if (onAction) {
      onAction("view");
    } else {
      close();
    }
  }

  return (
    <DashboardSheet
      onClose={close}
      pending={save.isPending || checking || updating}
      wide={showPassengers}
    >
      <DashboardSheetHeader
        description={id ? nav("bookings") : t("createDescription")}
        title={
          !id
            ? t("add")
            : record
              ? t(`sheetTitles.${sheetTitle}`, { code: record.code })
              : t("detail")
        }
        badge={
          record && (
            <BookingStatusBadge
              status={record.status}
              holdExpiresAt={record.holdExpiresAt}
            />
          )
        }
      />
      <DashboardSheetBody>
        {id ? (
          <>
            {record && <OperationProgress items={progress.data} />}
            {detailStatus}
            {record && action && !isEditingPassengers && (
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
                    onClose={backToDetail}
                    pending={updating}
                    onPendingChange={setUpdating}
                  />
                )}
                {action.id === "adjust-price" && (
                  <BookingPriceAdjustment
                    booking={record}
                    onClose={backToDetail}
                    onPendingChange={setUpdating}
                    reader={reader}
                    locale={locale}
                    canAdjustPrice={canAdjustPrice}
                  />
                )}
                {action.id === "confirm" && (
                  <BookingConfirmation
                    onClose={close}
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canConfirm={canConfirm}
                  />
                )}
                {action.id === "cancel" && (
                  <BookingCancellation
                    onClose={close}
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canCancel={canCancel}
                  />
                )}
              </>
            )}
            {record && showOverview && (
              <>
                <DetailList
                  items={[
                    { label: t("tour"), value: record.tourTitle },
                    {
                      label: t("departure"),
                      value: (
                        <DashboardRecordLink
                          href={
                            canViewDeparture && record.departureId
                              ? dashboardPath("departures", record.departureId)
                              : undefined
                          }
                        >
                          {record.departureCode}
                        </DashboardRecordLink>
                      ),
                    },
                    {
                      label: t("date"),
                      value: (
                        <time dateTime={record.departureDate}>
                          {formatDateOnly(record.departureDate)}
                        </time>
                      ),
                    },
                    {
                      label: t("passengers"),
                      value: (
                        <PassengerProgress
                          label="booking"
                          complete={record.passengers.length}
                          total={
                            record.adultCount +
                            record.childCount +
                            record.infantCount
                          }
                        />
                      ),
                    },
                  ]}
                />
                <DepartureMeetingDetails
                  meeting={record.meeting}
                  showTranslations
                />
                <section className="grid gap-2">
                  <h3 className="font-semibold">{t("contactSection")}</h3>
                  <DetailList
                    items={[
                      { label: t("name"), value: record.name },
                      { label: t("email"), value: record.email },
                      { label: t("phoneNumber"), value: record.phoneNumber },
                      ...(record.inquiryId && canReadInquiry
                        ? [
                            {
                              label: t("source"),
                              value: (
                                <BookingInquiryLink
                                  inquiryId={record.inquiryId}
                                  allowed
                                />
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </section>
                <section className="grid gap-2">
                  <h3 className="font-semibold">
                    {t("detailSections.charges")}
                  </h3>
                  <BookingBalanceNotice booking={record} />
                  <DetailList
                    items={[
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
                    ].map(([label, value]) => ({
                      label: String(label),
                      value,
                    }))}
                  />
                </section>
                <section className="grid gap-2">
                  <h3 className="font-semibold">
                    {t("detailSections.record")}
                  </h3>
                  <DetailList
                    items={[
                      ...(record.holdExpiresAt === record.createdAt
                        ? []
                        : [[t("hold"), formatDateTime(record.holdExpiresAt)]]),
                      [t("note"), record.note],
                      [
                        t("confirmedBy"),
                        record.confirmedBy === "system"
                          ? t("history.system")
                          : record.confirmedBy &&
                            creatorAccess && (
                              <BookingCreator
                                userId={record.confirmedBy}
                                access={creatorAccess}
                                customer={
                                  record.confirmedBy === record.customerUserId
                                }
                              />
                            ),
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
                            customer={
                              record.createdBy === record.customerUserId
                            }
                            access={creatorAccess}
                          />
                        ),
                      ],
                    ].map(([label, value]) => ({
                      label: String(label),
                      value: value || "—",
                    }))}
                  />
                </section>
                {record.status === "cancelled" && (
                  <BookingCancellation
                    booking={record}
                    reader={reader}
                    locale={locale}
                    canCancel={false}
                  />
                )}
              </>
            )}
            {record && showPassengers && (
              <BookingPassengers
                key={isEditingPassengers ? "edit" : "view"}
                booking={record}
                reader={reader}
                locale={locale}
                onClose={onAction ? () => onAction("passenger-list") : close}
                onPendingChange={setUpdating}
                canUpdate={isEditingPassengers}
                now={now.getTime()}
              />
            )}
            {record && section?.id === "payments" && (
              <BookingPayments
                paymentBlocked={
                  progress.isPending ||
                  progress.data?.some(
                    (item) => item.operation === "departureChange",
                  )
                }
                actorName={creatorAccess?.actorName}
                booking={record}
                reader={reader}
                permissions={permissions}
              />
            )}
            {record && section?.id === "history" && (
              <BookingHistory
                creatorAccess={creatorAccess}
                customerUserId={record.customerUserId}
                id={record.id}
                reader={reader}
                locale={locale}
              />
            )}
            {record &&
              selectedRequest &&
              section?.id === "customer-requests" && (
                <BookingCustomerRequestPanel
                  key={selectedRequest.id}
                  bookingId={record.id}
                  request={selectedRequest}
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
      </DashboardSheetBody>
      {id && !action && (
        <DashboardSheetFooter
          onClose={close}
          start={
            showOverview &&
            onAction &&
            cancelAction && (
              <Button
                variant="destructive"
                onClick={() => onAction(cancelAction.id)}
              >
                {t(cancelAction.label)}
              </Button>
            )
          }
        >
          {showOverview && onAction && editAction && (
            <Button onClick={() => onAction(editAction.id)}>
              {t(editAction.label)}
            </Button>
          )}
          {isPassengerList && onAction && passengerEditAction && (
            <Button onClick={() => onAction(passengerEditAction.id)}>
              {t("edit")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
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
