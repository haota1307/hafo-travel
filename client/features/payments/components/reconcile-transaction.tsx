"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { vndFormatOptions } from "@/lib/utils";
import {
  usePayments,
  useReconcileTransaction,
  type PaymentReader,
} from "../payments.queries";
import {
  reconciliationSchema,
  type PaymentTransaction,
  type ReconciliationInput,
} from "../payments.schema";

export function ReconcileTransaction({
  action,
  transaction,
  reader,
  close,
}: {
  action: ReconciliationInput["action"];
  transaction: PaymentTransaction;
  reader: PaymentReader;
  close: () => void;
}) {
  const t = useTranslations("dashboard.payment");
  const dashboard = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const format = useFormatter();
  const id = useId();
  const matching = action === "confirm";
  const title = t(matching ? "linkedReceipt" : "resolvedReceipt");
  const reconcile = useReconcileTransaction(reader, transaction.transactionId);
  const {
    register,
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm<ReconciliationInput>({
    mode: "onChange",
    resolver: zodResolver(reconciliationSchema),
    defaultValues: matching
      ? { action, paymentId: "", reason: "" }
      : { action, reason: "" },
  });
  const { setSearch, debouncedSearch } = useDebounceSearch();
  const requests = usePayments(
    reader,
    "requests",
    1,
    100,
    {
      method: "transfer",
      status: "PENDING",
      search: debouncedSearch,
    },
    matching,
  );
  const options = (requests.data?.items ?? []).flatMap((payment) => {
    if (
      "transactionId" in payment ||
      payment.amount !== transaction.amount ||
      payment.bankTransfer?.bankCode !== transaction.bankCode ||
      payment.bankTransfer.accountNumber !== transaction.accountNumber
    ) {
      return [];
    }

    return [
      {
        value: payment.paymentId,
        label: [
          payment.paymentCode,
          payment.bookingCode ?? payment.referenceId,
          payment.customerName,
        ]
          .filter(Boolean)
          .join(" · "),
      },
    ];
  });

  if (
    transaction.candidatePaymentId &&
    transaction.paymentCode &&
    transaction.bookingCode &&
    !options.some((option) => option.value === transaction.candidatePaymentId)
  ) {
    options.unshift({
      value: transaction.candidatePaymentId,
      label: [
        transaction.paymentCode,
        transaction.bookingCode,
        transaction.customerName,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }

  const [selected, setSelected] = useState<(typeof options)[number]>();

  async function submit(input: ReconciliationInput) {
    try {
      await reconcile.mutateAsync(input);
      toast.add({
        type: "success",
        title: t(matching ? "matchSuccess" : "resolveSuccess"),
      });
      close();
    } catch {
      toast.add({
        type: "error",
        title: t(matching ? "matchFailed" : "resolveFailed"),
      });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          close();
        }
      }}
    >
      <DialogContent
        portalContainer={container}
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {t(matching ? "matchDescription" : "resolveDescription", {
              amount: format.number(transaction.amount, vndFormatOptions),
              code: transaction.referenceCode || transaction.transactionId,
            })}
          </DialogDescription>
        </DialogHeader>
        <form className="grid min-w-0 gap-4" onSubmit={handleSubmit(submit)}>
          {matching && (
            <>
              <Controller
                control={control}
                name="paymentId"
                render={({ field, fieldState }) => (
                  <FormCombobox
                    name={field.name}
                    label={t("requests")}
                    placeholder={t("searchRequests")}
                    required
                    disabled={isSubmitting}
                    options={
                      selected &&
                      !options.some((item) => item.value === selected.value)
                        ? [selected, ...options]
                        : options
                    }
                    selection={{
                      value: field.value,
                      onChange: (value) => {
                        setSelected(
                          options.find((item) => item.value === value),
                        );
                        field.onChange(value);
                      },
                      onBlur: field.onBlur,
                      invalid: fieldState.invalid,
                    }}
                    remoteSearch={{
                      placeholder: t("searchRequests"),
                      onChange: setSearch,
                      results: options,
                    }}
                  />
                )}
              />
              {requests.isError ? (
                <PageError
                  className="min-h-0"
                  onRetry={() => requests.refetch()}
                  retrying={requests.isFetching}
                />
              ) : requests.isPending ? (
                <p role="status">{t("loading")}</p>
              ) : (
                requests.data.total > 100 && (
                  <p className="text-muted-foreground">{t("narrowSearch")}</p>
                )
              )}
            </>
          )}
          <Field>
            <FieldLabel htmlFor={id}>
              {t("reason")} <span className="text-destructive">*</span>
            </FieldLabel>
            <Textarea
              id={id}
              required
              disabled={isSubmitting}
              {...register("reason")}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={close}
            >
              {dashboard("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || !isValid}>
              {title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
