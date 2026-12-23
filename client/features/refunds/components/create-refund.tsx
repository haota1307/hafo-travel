"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { TimePicker } from "@/components/shared/time-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import type { Booking } from "@/features/bookings/bookings.schema";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  isRefundOutcomeUnconfirmed,
  useCreateRefund,
} from "../refunds.queries";
import {
  refundBankReferenceMaxLength,
  refundFormSchema,
  refundReasons,
  type CreateRefundInput,
  type Refund,
  type RefundFormValues,
} from "../refunds.schema";
import {
  RefundAttachmentPicker,
  useRefundAttachmentUploads,
} from "./refund-attachment-picker";

const vietnamOffsetMs = 7 * 3_600_000;
const refundLimitError = /^REFUND_LIMIT_EXCEEDED:(\d+)$/;

export function CreateRefund({
  reader,
  booking,
  onClose,
  onCreated,
}: {
  reader: BookingReader;
  booking: Pick<Booking, "id" | "code" | "status" | "refundableVnd">;
  onClose: () => void;
  onCreated?: (refund: Refund) => void;
}) {
  const {
    id: bookingId,
    code: bookingCode,
    status: bookingStatus,
    refundableVnd = 0,
  } = booking;
  const t = useTranslations("dashboard.refund");
  const format = useFormatter();
  const now = useNow({ updateInterval: 1000 });
  const { container } = useDashboardLayout();
  const submitting = useRef(false);
  const [serverLimit, setServerLimit] = useState<number>();
  const [openedAt] = useState(() =>
    new Date(Date.now() + vietnamOffsetMs).toISOString(),
  );
  const today = new Date(now.getTime() + vietnamOffsetMs)
    .toISOString()
    .slice(0, 10);
  const create = useCreateRefund(reader, bookingId);
  const uploads = useRefundAttachmentUploads(bookingId);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RefundFormValues>({
    resolver: zodResolver(refundFormSchema),
    defaultValues: {
      method: "cash",
      bankReference: "",
      reason:
        bookingStatus === "cancelled" ? "booking_cancelled" : "overpayment",
      date: openedAt.slice(0, 10),
      time: openedAt.slice(11, 19),
      reasonDetail: "",
      note: "",
    },
  });
  const reason = useWatch({ control, name: "reason" });
  const method = useWatch({ control, name: "method" });
  const amount = useWatch({ control, name: "amount" });
  const [date, time] = useWatch({ control, name: ["date", "time"] });
  const occurredAt = new Date(`${date}T${time}+07:00`);
  const invalidTime =
    !Number.isFinite(occurredAt.getTime()) ||
    occurredAt.getTime() > now.getTime();
  const limit = Math.min(refundableVnd, serverLimit ?? refundableVnd);
  const overLimit = amount > limit;
  const retryInput =
    create.isError && isRefundOutcomeUnconfirmed(create.error)
      ? create.variables
      : undefined;
  const disabled = create.isPending || Boolean(retryInput) || limit <= 0;
  const errorMessage =
    create.error instanceof HttpError ? create.error.message : "";
  const newLimit = refundLimitError.exec(errorMessage)?.[1];
  const historicalLimit = /^REFUND_HISTORICAL_LIMIT_EXCEEDED:(\d+)$/.exec(
    errorMessage,
  )?.[1];
  let saveError = t("saveError");

  if (retryInput) {
    saveError = t("retryUnconfirmed");
  } else if (historicalLimit) {
    saveError = t("historicalLimit", {
      limit: format.number(Number(historicalLimit), vndFormatOptions),
    });
  } else if (newLimit) {
    saveError = t("limitChanged", {
      limit: format.number(Number(newLimit), vndFormatOptions),
    });
  } else if (errorMessage === "REFUND_TIME_IN_FUTURE") {
    saveError = t("timeError");
  } else if (errorMessage === "REFUND_BANK_REFERENCE_DUPLICATE") {
    saveError = t("bankReferenceDuplicate");
  }

  function submit(input: CreateRefundInput) {
    if (submitting.current) {
      return;
    }

    submitting.current = true;
    create.mutate(input, {
      onError: (error) => {
        submitting.current = false;

        if (uploads.markConfirmationError(error)) {
          create.reset();
        }

        if (error instanceof HttpError) {
          const updatedLimit = refundLimitError.exec(error.message)?.[1];

          if (error.status === 409 && updatedLimit !== undefined) {
            setServerLimit(Number(updatedLimit));
          }
        }
      },
      onSuccess: (refund) => {
        onCreated?.(refund);
        onClose();
      },
    });
  }

  return (
    <DashboardSheet onClose={onClose} pending={create.isPending}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle className="text-xl font-semibold">{t("create")}</SheetTitle>
        <SheetDescription>
          {t("bookingLimit", {
            booking: bookingCode,
            limit: format.number(limit, vndFormatOptions),
          })}
        </SheetDescription>
      </SheetHeader>
      <form
        className="grid gap-4 px-5 pb-6"
        onSubmit={(event) => {
          void handleSubmit(
            ({ amount, method, bankReference, reason, reasonDetail, note }) => {
              if (disabled || invalidTime || overLimit || uploads.blocked) {
                return;
              }

              submit({
                amount,
                method,
                bankReference:
                  method === "transfer"
                    ? bankReference || undefined
                    : undefined,
                reason,
                reasonDetail: reason === "other" ? reasonDetail : "",
                note,
                bookingId,
                occurredAt: occurredAt.toISOString(),
                ...(uploads.attachmentIds.length > 0 && {
                  attachmentIds: uploads.attachmentIds,
                }),
              });
            },
          )(event);
        }}
      >
        <Field>
          <FieldLabel htmlFor="refund-amount">
            {t("amount")} <span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="refund-amount"
            type="number"
            required
            min={1}
            max={limit}
            disabled={disabled}
            aria-invalid={Boolean(errors.amount) || overLimit}
            {...register("amount", { valueAsNumber: true })}
          />
          {(errors.amount || overLimit) && (
            <FieldError>{t("amountError")}</FieldError>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="refund-method">
            {t("method")} <span className="text-destructive">*</span>
          </FieldLabel>
          <Controller
            control={control}
            name="method"
            render={({ field }) => (
              <Select
                items={[
                  { value: "cash", label: t("cash") },
                  { value: "transfer", label: t("transfer") },
                ]}
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                disabled={disabled}
                required
              >
                <SelectTrigger id="refund-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent portalContainer={container}>
                  <SelectItem value="cash">{t("cash")}</SelectItem>
                  <SelectItem value="transfer">{t("transfer")}</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        {method === "transfer" && (
          <Field>
            <FieldLabel htmlFor="refund-bank-reference">
              {t("bankReference")}
            </FieldLabel>
            <Input
              id="refund-bank-reference"
              maxLength={refundBankReferenceMaxLength}
              disabled={disabled}
              aria-invalid={Boolean(errors.bankReference)}
              {...register("bankReference")}
            />
            {errors.bankReference && (
              <FieldError>
                {errors.bankReference.type === "too_big"
                  ? t("bankReferenceLength", {
                      max: refundBankReferenceMaxLength,
                    })
                  : errors.bankReference.message}
              </FieldError>
            )}
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="refund-date">
              {t("date")} <span className="text-destructive">*</span>
            </FieldLabel>
            <Controller
              control={control}
              name="date"
              render={({ field }) => (
                <FormDatePicker
                  {...field}
                  id="refund-date"
                  label={t("date")}
                  max={new Date(`${today}T00:00:00`)}
                  disabled={disabled}
                  invalid={invalidTime || Boolean(errors.date)}
                />
              )}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="refund-time">
              {t("time")} <span className="text-destructive">*</span>
            </FieldLabel>
            <TimePicker
              id="refund-time"
              required
              disabled={disabled}
              aria-invalid={invalidTime || Boolean(errors.time)}
              {...register("time")}
            />
          </Field>
        </div>
        {(invalidTime || errors.date || errors.time) && (
          <FieldError>{t("timeError")}</FieldError>
        )}
        <Field>
          <FieldLabel htmlFor="refund-reason">
            {t("reason")} <span className="text-destructive">*</span>
          </FieldLabel>
          <Controller
            control={control}
            name="reason"
            render={({ field }) => (
              <Select
                items={refundReasons.map((value) => ({
                  value,
                  label: t(value),
                }))}
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                disabled={disabled}
                required
              >
                <SelectTrigger id="refund-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent portalContainer={container}>
                  {refundReasons.map((item) => (
                    <SelectItem key={item} value={item}>
                      {t(item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        {reason === "other" && (
          <Field>
            <FieldLabel htmlFor="refund-reason-detail">
              {t("reasonDetail")} <span className="text-destructive">*</span>
            </FieldLabel>
            <Textarea
              id="refund-reason-detail"
              required
              maxLength={1000}
              disabled={disabled}
              aria-invalid={Boolean(errors.reasonDetail)}
              {...register("reasonDetail")}
            />
            {errors.reasonDetail && <FieldError>{t("reasonError")}</FieldError>}
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="refund-note">{t("note")}</FieldLabel>
          <Textarea
            id="refund-note"
            maxLength={2000}
            disabled={disabled}
            {...register("note")}
          />
        </Field>
        <RefundAttachmentPicker uploads={uploads} disabled={disabled} />
        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            {saveError}
          </p>
        )}
        <div className="flex justify-end">
          {retryInput ? (
            <Button type="button" onClick={() => submit(retryInput)}>
              {t("retrySave")}
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={disabled || invalidTime || overLimit || uploads.blocked}
            >
              {t(create.isPending ? "saving" : "save")}
            </Button>
          )}
        </div>
      </form>
    </DashboardSheet>
  );
}
