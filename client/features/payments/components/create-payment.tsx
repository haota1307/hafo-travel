"use client";

import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, QrCode } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { PageError } from "@/components/shared/page-error";
import { TimePicker } from "@/components/shared/time-picker";
import { Textarea } from "@/components/ui/textarea";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  usePaymentBookings,
  useBookingBalance,
  useCreatePayment,
  type PaymentReader,
} from "../payments.queries";
import {
  paymentFormSchema,
  type Payment,
  type PaymentFormValues,
} from "../payments.schema";
import {
  collectionAmount,
  isValidCollection,
  PaymentAmountFields,
} from "./payment-amount-fields";

type CreationProps = {
  reader: PaymentReader;
  bookingId?: string;
  onCreated: (payment: Payment) => void;
};

export function CreatePayment({
  permissions,
  ...props
}: CreationProps & { permissions: string[] }) {
  const t = useTranslations("dashboard.payment");
  const [method, setMethod] = useState<"cash" | "transfer">();
  const access = usePagePermissions("payments", permissions);
  const canTransfer = access.can("payment.create");
  const canCollectCash = access.can("payment.collect_cash");

  if (!canTransfer && !canCollectCash) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canTransfer && (
        <Button type="button" onClick={() => setMethod("transfer")}>
          <QrCode />
          {t("create")}
        </Button>
      )}
      {canCollectCash && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setMethod("cash")}
        >
          <Banknote />
          {t("collectCash")}
        </Button>
      )}
      {method && (method === "cash" ? canCollectCash : canTransfer) && (
        <PaymentForm
          {...props}
          cash={method === "cash"}
          close={() => setMethod(undefined)}
        />
      )}
    </div>
  );
}

export function PaymentForm({
  reader,
  bookingId,
  onCreated,
  close,
  cash,
  replace,
}: CreationProps & { cash: boolean; close: () => void; replace?: Payment }) {
  const t = useTranslations("dashboard.payment");
  const progress = useTranslations("operationProgress");
  const format = useFormatter();
  const [openedAt] = useState(() => new Date());
  const localTime = new Date(openedAt.getTime() + 7 * 3600000).toISOString();
  const { setSearch, debouncedSearch } = useDebounceSearch();
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { isDirty, errors },
  } = useForm<PaymentFormValues>({
    defaultValues: {
      bookingId: bookingId ?? "",
      expiresInMinutes: 15,
      cashDate: localTime.slice(0, 10),
      cashTime: localTime.slice(11, 19),
      note: "",
      collection: { paymentType: "full" },
    },
    resolver: zodResolver(paymentFormSchema),
  });
  const id = useWatch({ control, name: "bookingId" });
  const collection = useWatch({ control, name: "collection" });
  const [date, time] = useWatch({ control, name: ["cashDate", "cashTime"] });
  const occurredAt =
    date === localTime.slice(0, 10) && time === localTime.slice(11, 19)
      ? openedAt
      : new Date(`${date}T${time}+07:00`);
  const bookings = usePaymentBookings(reader, debouncedSearch, !bookingId);
  const balance = useBookingBalance(reader, id);
  const create = useCreatePayment(reader);
  const order = balance.data;
  const invalidTime =
    cash &&
    order &&
    (!Number.isFinite(occurredAt.getTime()) ||
      occurredAt.getTime() < Date.parse(order.createdAt) ||
      occurredAt.getTime() > new Date().getTime());
  const invalidCollection =
    order && !replace && !isValidCollection(order, collection);
  const unavailable =
    order &&
    (order.updatingFare ||
      order.status === "cancelled" ||
      (replace
        ? order.pendingVnd < replace.amount ||
          order.remainingVnd < order.pendingVnd
        : order.remainingVnd <= order.pendingVnd ||
          (!order.depositPaid && order.pendingVnd > 0)));
  const options = (bookings.data ?? []).map(({ id, code, name }) => ({
    value: id,
    label: `${code} · ${name}`,
  }));
  const selected =
    order && !options.some((item) => item.value === order.id)
      ? [
          { value: order.id, label: `${order.code} · ${order.name}` },
          ...options,
        ]
      : options;

  function submit({
    bookingId,
    collection,
    expiresInMinutes,
    note,
  }: PaymentFormValues) {
    if (
      !order ||
      unavailable ||
      invalidTime ||
      invalidCollection ||
      create.isPending
    ) {
      return;
    }

    create.mutate(
      {
        bookingId,
        ...(cash
          ? {
              occurredAt: occurredAt.toISOString(),
              note: note?.trim() || undefined,
              replacePaymentId: replace?.paymentId,
            }
          : { expiresInMinutes }),
        paymentType: replace?.paymentType ?? collection.paymentType,
        amount: replace?.amount ?? collectionAmount(order, collection),
      },
      {
        onSuccess: (payment) => {
          close();
          onCreated(payment);
        },
      },
    );
  }

  return (
    <DashboardSheet onClose={close} pending={create.isPending}>
      <DashboardSheetHeader
        title={t(replace ? "switchToCash" : cash ? "collectCash" : "create")}
        description={
          replace
            ? t("switchDescription", {
                code: replace.paymentCode,
                amount: format.number(replace.amount, vndFormatOptions),
              })
            : t(cash ? "cashDescription" : "createDescription")
        }
      />
      <form
        className="flex grow shrink-0 flex-col gap-4 px-5"
        onSubmit={handleSubmit(submit)}
      >
        <SheetDraft dirty={isDirty} />
        {!bookingId && (
          <Controller
            control={control}
            name="bookingId"
            render={({ field, fieldState }) => (
              <FormCombobox
                name={field.name}
                label={t("booking")}
                placeholder={t("choose")}
                options={selected}
                required
                disabled={create.isPending}
                selection={{
                  value: field.value,
                  onChange: (id) => {
                    field.onChange(id);
                    setValue("collection", { paymentType: "full" });
                    create.reset();
                  },
                  onBlur: field.onBlur,
                  invalid: fieldState.invalid,
                }}
                remoteSearch={{
                  placeholder: t("searchBooking"),
                  onChange: setSearch,
                  results: options,
                }}
              />
            )}
          />
        )}
        {bookings.isError && <PageError onRetry={() => bookings.refetch()} />}
        {balance.isError ? (
          <PageError onRetry={() => balance.refetch()} />
        ) : id && balance.isPending ? (
          <p role="status">{t("loading")}</p>
        ) : (
          order && (
            <>
              {bookingId && (
                <p className="font-medium">
                  {order.code} · {order.name}
                </p>
              )}
              <dl className="grid gap-2 rounded-lg border p-4">
                {(
                  ["totalVnd", "paidVnd", "pendingVnd", "remainingVnd"] as const
                ).map((key) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 last:border-t last:pt-2"
                  >
                    <dt className="text-muted-foreground">{t(key)}</dt>
                    <dd className="font-semibold tabular-nums">
                      {format.number(order[key], vndFormatOptions)}
                    </dd>
                  </div>
                ))}
              </dl>
              {unavailable ? (
                <p role="alert" className="text-sm text-destructive">
                  {order.updatingFare
                    ? progress("departureChange.syncing")
                    : t("unavailable")}
                </p>
              ) : (
                <>
                  {!replace && (
                    <Controller
                      control={control}
                      name="collection"
                      render={({ field }) => (
                        <PaymentAmountFields
                          order={order}
                          value={field.value}
                          onChange={field.onChange}
                          disabled={create.isPending}
                        />
                      )}
                    />
                  )}
                  {cash ? (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <Field>
                          <FieldLabel htmlFor="cash-date">
                            {t("cashDate")}
                            <span className="text-destructive">*</span>
                          </FieldLabel>
                          <Controller
                            control={control}
                            name="cashDate"
                            render={({ field }) => (
                              <FormDatePicker
                                {...field}
                                label={t("cashDate")}
                                id="cash-date"
                                max={
                                  new Date(localTime.slice(0, 10) + "T00:00:00")
                                }
                                disabled={create.isPending}
                                invalid={!!invalidTime}
                              />
                            )}
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="cash-time">
                            {t("cashTime")}
                            <span className="text-destructive">*</span>
                          </FieldLabel>
                          <TimePicker
                            id="cash-time"
                            required
                            disabled={create.isPending}
                            aria-invalid={invalidTime}
                            {...register("cashTime")}
                          />
                        </Field>
                      </div>
                      {invalidTime && (
                        <FieldError>{t("receiptTimeError")}</FieldError>
                      )}
                      <Field>
                        <FieldLabel htmlFor="cash-note">{t("note")}</FieldLabel>
                        <Textarea
                          id="cash-note"
                          disabled={create.isPending}
                          {...register("note")}
                        />
                      </Field>
                    </>
                  ) : (
                    <Field>
                      <FieldLabel htmlFor="payment-minutes">
                        {t("duration")}
                        <span className="text-destructive">*</span>
                      </FieldLabel>
                      <Input
                        id="payment-minutes"
                        type="number"
                        min={1}
                        required
                        disabled={create.isPending}
                        {...register("expiresInMinutes", {
                          valueAsNumber: true,
                        })}
                      />
                      {errors.expiresInMinutes && (
                        <FieldError>{t("durationError")}</FieldError>
                      )}
                      {order.status === "pending" && (
                        <p className="text-sm text-muted-foreground">
                          {t("hold", {
                            time: formatDateTime(order.holdExpiresAt),
                          })}
                        </p>
                      )}
                    </Field>
                  )}
                </>
              )}
            </>
          )
        )}
        {create.isError && !unavailable && (
          <p role="alert" className="text-sm text-destructive">
            {t(
              create.error instanceof HttpError && create.error.status === 409
                ? "unavailable"
                : cash
                  ? "cashError"
                  : "createError",
            )}
          </p>
        )}
        <DashboardSheetFooter onClose={close} pending={create.isPending}>
          <Button
            type="submit"
            disabled={
              !order ||
              unavailable ||
              invalidCollection ||
              invalidTime ||
              balance.isFetching ||
              balance.isError ||
              create.isPending
            }
          >
            {cash ? <Banknote /> : <QrCode />}
            {t(cash ? "collectCash" : "getQr")}
          </Button>
        </DashboardSheetFooter>
      </form>
    </DashboardSheet>
  );
}
