"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { useState, useId } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { vndFormatOptions } from "@/lib/utils";

import {
  CancellationImpactSchema,
  CancellationReasonSchema,
  CancellationDetailsSchema,
} from "../departure-operations.schema";
import {
  useCancelDeparture,
  useCancellationPreview,
} from "../departure-operations.queries";

function Impact({ data }: { data: z.infer<typeof CancellationImpactSchema> }) {
  const t = useTranslations("dashboard.departureOperations.cancellation");
  const formatter = useFormatter();

  return (
    <div className="rounded-lg border p-3 text-sm">
      <p>
        {t("impact", {
          total: data.pending + data.confirmed,
          pending: data.pending,
          confirmed: data.confirmed,
          passengers: data.passengers,
        })}
      </p>
      {data.retainedVnd !== undefined && (
        <p>
          {t("amount", {
            amount: formatter.number(data.retainedVnd, vndFormatOptions),
          })}
        </p>
      )}
    </div>
  );
}

const HistorySchema = CancellationImpactSchema.extend(
  CancellationDetailsSchema.shape,
);

export function CancellationHistory({ detailsJson }: { detailsJson: string }) {
  const t = useTranslations("dashboard.departureOperations.cancellation");
  const result = HistorySchema.safeParse(JSON.parse(detailsJson));

  if (!result.success) {
    return null;
  }

  const data = result.data;

  return (
    <>
      <Impact data={data} />
      <p>
        {t(`reasons.${data.reason}`)} · {data.explanation}
      </p>
      {data.internalNote && (
        <p>
          {t("note")} · {data.internalNote}
        </p>
      )}
    </>
  );
}

export function DepartureCancellation({
  reader,
  id,
}: {
  reader: DepartureReader;
  id: string;
}) {
  const t = useTranslations("dashboard.departureOperations.cancellation");
  const { container } = useDashboardLayout();
  const field = useId();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { leave, dialog } = useDiscardChanges(open && dirty);
  const preview = useCancellationPreview(reader, id, open);
  const mutation = useCancelDeparture(reader, id);

  return (
    <div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (mutation.isPending) {
            return;
          }

          if (next) {
            setDirty(false);
            setOpen(true);
            mutation.reset();
            void preview.refetch();
          } else {
            leave(() => setOpen(false));
          }
        }}
      >
        <DialogTrigger render={<Button variant="destructive" />}>
          {t("title")}
        </DialogTrigger>
        <DialogContent portalContainer={container}>
          {dialog}
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          {preview.isError ? (
            <p role="alert">{t("unavailable")}</p>
          ) : (
            preview.data && <Impact data={preview.data} />
          )}
          <form
            onChange={(event) =>
              setDirty(
                Array.from(new FormData(event.currentTarget).values()).some(
                  Boolean,
                ),
              )
            }
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const reason = CancellationReasonSchema.safeParse(
                form.get("reason"),
              );
              const explanation = String(form.get("explanation")).trim();

              if (
                !reason.success ||
                !explanation ||
                !preview.data ||
                preview.isFetching ||
                preview.isError ||
                mutation.isPending
              ) {
                return;
              }

              mutation.mutate(
                {
                  reason: reason.data,
                  explanation,
                  internalNote: String(form.get("note")).trim() || undefined,
                  impactRevision: preview.data.impactRevision,
                },
                {
                  onSuccess: () => setOpen(false),
                  onError: () => void preview.refetch(),
                },
              );
            }}
          >
            <Field>
              <FieldLabel htmlFor={field}>
                {t("reason")}{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <NativeSelect id={field} required name="reason" defaultValue="">
                <NativeSelectOption value="" disabled>
                  {t("choose")}
                </NativeSelectOption>
                {CancellationReasonSchema.options.map((value) => (
                  <NativeSelectOption value={value} key={value}>
                    {t(`reasons.${value}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={field + "explanation"}>
                {t("explanation")}{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <Textarea
                id={field + "explanation"}
                name="explanation"
                required
                maxLength={1000}
                onChange={(event) =>
                  event.target.setCustomValidity(
                    event.target.value.trim() ? "" : t("explanation"),
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={field + "note"}>{t("note")}</FieldLabel>
              <Textarea id={field + "note"} name="note" maxLength={1000} />
            </Field>
            {mutation.isError && (
              <p role="alert" className="text-destructive">
                {t("error")}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => leave(() => setOpen(false))}
                disabled={mutation.isPending}
              >
                {t("back")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  !preview.data ||
                  preview.isError ||
                  preview.isFetching ||
                  mutation.isPending
                }
              >
                {t("confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
