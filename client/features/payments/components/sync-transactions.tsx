"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CloudDownload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { TimePicker } from "@/components/shared/time-picker";
import { Button } from "@/components/ui/button";
import {
  SheetDraft,
  SheetCancelButton,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { useSyncTransactions, type PaymentReader } from "../payments.queries";
import {
  syncFormSchema,
  type SyncFormValues,
  type SyncRange,
} from "../payments.schema";

export function SyncTransactions({ reader }: { reader: PaymentReader }) {
  const dashboard = useTranslations("dashboard");
  const t = useTranslations("dashboard.payment");
  const [open, setOpen] = useState(false);
  const sync = useSyncTransactions(reader);
  const {
    control,
    register,
    reset,
    handleSubmit,
    formState: { isValid, isDirty },
  } = useForm<SyncFormValues, unknown, SyncRange>({
    mode: "onChange",
    resolver: zodResolver(syncFormSchema),
  });

  const isSubmitting = sync.isPending;

  function changeOpen(next: boolean) {
    if (isSubmitting) {
      return;
    }

    if (next) {
      const now = new Date(Date.now() + 7 * 3600000).toISOString();
      const today = now.slice(0, 10);

      sync.reset();
      reset({
        fromDate: today,
        fromTime: "00:00:00",
        toDate: today,
        toTime: now.slice(11, 19),
      });
    }

    setOpen(next);
  }

  function submit(range: SyncRange) {
    sync.mutate(range, {
      onSuccess: ({ processed }) => {
        toast.add({
          type: "success",
          title: t("syncSuccess", { count: processed }),
        });
        setOpen(false);
      },
    });
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => changeOpen(true)}>
        <CloudDownload />
        {dashboard("nav.syncTransactions")}
      </Button>
      {open && (
        <DashboardSheet
          onClose={() => changeOpen(false)}
          pending={isSubmitting}
        >
          <DashboardSheetHeader
            title={dashboard("nav.syncTransactions")}
            description={dashboard("nav.transactions")}
          />
          <DashboardSheetBody>
            <SheetDraft dirty={isDirty} />
            <form
              className="flex grow shrink-0 flex-col gap-4"
              onSubmit={handleSubmit(submit)}
            >
              <p className="text-muted-foreground wrap-anywhere">
                {t("syncDescription")}
              </p>{" "}
              {(["from", "to"] as const).map((bound) => {
                const date = `${bound}Date` as const;
                const time = `${bound}Time` as const;

                return (
                  <div key={bound} className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor={date}>
                        {t(date)} <span className="text-destructive">*</span>
                      </FieldLabel>
                      <Controller
                        control={control}
                        name={date}
                        render={({ field, fieldState }) => (
                          <FormDatePicker
                            {...field}
                            id={date}
                            label={t(date)}
                            disabled={isSubmitting}
                            invalid={fieldState.invalid}
                          />
                        )}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={time}>
                        {t(time)} <span className="text-destructive">*</span>
                      </FieldLabel>
                      <TimePicker
                        id={time}
                        required
                        disabled={isSubmitting}
                        {...register(time)}
                      />
                    </Field>
                  </div>
                );
              })}
              {!isValid && <FieldError>{t("syncRangeError")}</FieldError>}
              {sync.isError && <FieldError>{t("syncFailed")}</FieldError>}
              <DashboardSheetFooter>
                <SheetCancelButton
                  type="button"
                  variant="outline"
                  onClick={() => changeOpen(false)}
                  disabled={isSubmitting}
                >
                  {dashboard("cancel")}
                </SheetCancelButton>
                <Button type="submit" disabled={!isValid || isSubmitting}>
                  {isSubmitting
                    ? t("syncing")
                    : dashboard("nav.syncTransactions")}
                </Button>
              </DashboardSheetFooter>
            </form>
          </DashboardSheetBody>
        </DashboardSheet>
      )}
    </>
  );
}
