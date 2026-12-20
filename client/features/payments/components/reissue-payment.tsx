"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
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
  const dashboard = useTranslations("dashboard");
  const format = useFormatter();
  const id = useId();
  const { container } = useDashboardLayout();
  const balance = useBookingBalance(reader, payment.referenceId);
  const reissue = useReissuePayment(reader, payment);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReissuePaymentInput>({
    defaultValues: { expiresInMinutes: 15 },
    resolver: zodResolver(reissuePaymentSchema),
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !reissue.isPending) {
          close();
        }
      }}
    >
      <DialogContent portalContainer={container} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("reissue")}</DialogTitle>
          <DialogDescription>
            {t("reissueDescription", {
              amount: format.number(payment.amount, vndFormatOptions),
              code: payment.paymentCode,
            })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={handleSubmit(async (input) => {
            try {
              const qr = await reissue.mutateAsync(input);

              close();
              onReissued?.(qr.paymentId);
            } catch {
              toast.add({ type: "error", title: t("reissueFailed") });
            }
          })}
        >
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
            {balance.data?.status === "pending" && (
              <p className="text-sm text-muted-foreground">
                {t("hold", {
                  time: formatDateTime(balance.data.holdExpiresAt),
                })}
              </p>
            )}
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={reissue.isPending}
              onClick={close}
            >
              {dashboard("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                reissue.isPending ||
                balance.data?.status === "cancelled"
              }
            >
              {t("reissue")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
