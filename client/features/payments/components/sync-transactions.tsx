"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CloudDownload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { TimePicker } from "@/components/shared/time-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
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
  const { container } = useDashboardLayout();
  const [open, setOpen] = useState(false);
  const sync = useSyncTransactions(reader);
  const {
    control,
    register,
    reset,
    handleSubmit,
    formState: { isValid },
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
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" />}>
        <CloudDownload />
        {dashboard("nav.syncTransactions")}
      </DialogTrigger>
      <DialogContent
        portalContainer={container}
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{dashboard("nav.syncTransactions")}</DialogTitle>
          <DialogDescription>{t("syncDescription")}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={handleSubmit(submit)}>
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
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => changeOpen(false)}
              disabled={isSubmitting}
            >
              {dashboard("cancel")}
            </Button>
            <Button type="submit" disabled={!isValid || isSubmitting}>
              {isSubmitting ? t("syncing") : dashboard("nav.syncTransactions")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
