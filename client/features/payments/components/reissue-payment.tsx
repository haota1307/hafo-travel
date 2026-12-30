"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  SheetCancelButton,
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import {
  useBookingBalance,
  useReissuePayment,
  type PaymentReader,
} from "../payments.queries";
import {
  reissuePaymentSchema,
  type Payment,
  type ReissuePaymentInput,
} from "../payments.schema";

export function ReissuePayment({
  payment,
  reader,
  close,
  onReissued,
}: {
  payment: Payment;
  reader: PaymentReader;
  close: () => void;
  onReissued?: (id: string) => void;
}) {
  const t = useTranslations("dashboard.payment");
  const progress = useTranslations("operationProgress");
  const dashboard = useTranslations("dashboard");
  const format = useFormatter();
  const id = useId();
  const balance = useBookingBalance(reader, payment.referenceId);
  const reissue = useReissuePayment(reader, payment);
  const {
    register,
    handleSubmit,
    formState: { isDirty, errors, isSubmitting },
  } = useForm<ReissuePaymentInput>({
    defaultValues: { expiresInMinutes: 15 },
    resolver: zodResolver(reissuePaymentSchema),
  });

  return (
    <DashboardSheet onClose={close} pending={isSubmitting || reissue.isPending}>
      <DashboardSheetHeader
        title={t("reissue")}
        description={dashboard("nav.payments")}
      />
      <DashboardSheetBody>
        <form
          className="flex grow shrink-0 flex-col gap-4"
          onSubmit={handleSubmit(async (input) => {
            if (balance.data?.updatingFare) {
              return;
            }

            try {
              const qr = await reissue.mutateAsync(input);

              close();
              onReissued?.(qr.paymentId);
            } catch {
              toast.add({ type: "error", title: t("reissueFailed") });
            }
          })}
        >
          <SheetDraft dirty={isDirty} />
          <p className="text-muted-foreground wrap-anywhere">
            {t("reissueDescription", {
              amount: format.number(payment.amount, vndFormatOptions),
              code: payment.paymentCode,
            })}
          </p>{" "}
          <Field>
            <FieldLabel htmlFor={id}>
              {t("duration")} <span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id={id}
              type="number"
              required
              min={1}
              max={2147483647}
              {...register("expiresInMinutes", { valueAsNumber: true })}
              disabled={reissue.isPending}
            />
            {errors.expiresInMinutes && (
              <FieldError>{t("durationError")}</FieldError>
            )}
            {balance.data?.updatingFare && (
              <p role="status">{progress("departureChange.syncing")}</p>
            )}
            {balance.data?.status === "pending" && (
              <p className="text-sm text-muted-foreground">
                {t("hold", {
                  time: formatDateTime(balance.data.holdExpiresAt),
                })}
              </p>
            )}
          </Field>
          <DashboardSheetFooter>
            <SheetCancelButton
              type="button"
              variant="outline"
              disabled={reissue.isPending}
              onClick={close}
            >
              {dashboard("cancel")}
            </SheetCancelButton>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                reissue.isPending ||
                balance.isPending ||
                balance.data?.updatingFare ||
                balance.data?.status === "cancelled"
              }
            >
              {t("reissue")}
            </Button>
          </DashboardSheetFooter>
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}
