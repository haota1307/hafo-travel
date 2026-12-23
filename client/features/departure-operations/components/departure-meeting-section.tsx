"use client";

import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, parseISO, subDays } from "date-fns";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { HttpError } from "@/lib/http";

import {
  DepartureMeetingSchema,
  type DepartureMeeting,
} from "../departure-meeting.schema";
import { useUpdateDepartureMeeting } from "../departure-operations.queries";
import type { DepartureOperation } from "../departure-operations.schema";
import { DepartureMeetingDetails } from "./departure-meeting-details";
import { DepartureNotificationForm } from "./departure-notifications";

const inputs = [
  { name: "time", type: "time", required: true },
  { name: "locationName", type: "text", required: true, maxLength: 160 },
  { name: "address", type: "text", required: true, maxLength: 300 },
  { name: "mapsUrl", type: "url", required: false, maxLength: 1000 },
  { name: "contactPhone", type: "tel", required: false, maxLength: 40 },
] as const;

export function DepartureMeetingSection({
  reader,
  locale,
  operation,
  canEdit,
  canNotify,
}: {
  reader: DepartureReader;
  locale: string;
  operation: DepartureOperation;
  canEdit: boolean;
  canNotify: boolean;
}) {
  const t = useTranslations("departureMeeting");
  const [editing, setEditing] = useState(false);
  const [noticeStep, setNoticeStep] = useState<"idle" | "prompt" | "compose">(
    "idle",
  );

  return (
    <section className="space-y-4 rounded-lg border p-4">
      {editing && canEdit ? (
        <DepartureMeetingForm
          reader={reader}
          locale={locale}
          operation={operation}
          close={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            setNoticeStep(
              canNotify && saved.meetingScheduleChanged ? "prompt" : "idle",
            );
          }}
        />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <DepartureMeetingDetails meeting={operation.meeting} />
          {canEdit && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          )}
        </div>
      )}
      {canNotify && (
        <AlertDialog
          open={noticeStep === "prompt"}
          onOpenChange={(open) => {
            if (!open) {
              setNoticeStep("idle");
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("notifyTitle")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("notifyDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("notifyDecline")}</AlertDialogCancel>
              <AlertDialogAction onClick={() => setNoticeStep("compose")}>
                {t("notifyContinue")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {canNotify && !editing && noticeStep === "compose" && (
        <DepartureNotificationForm
          reader={reader}
          id={operation.id}
          kind="meeting_change"
        />
      )}
    </section>
  );
}

function DepartureMeetingForm({
  reader,
  locale,
  operation,
  close,
  onSaved,
}: {
  reader: DepartureReader;
  locale: string;
  operation: DepartureOperation;
  close: () => void;
  onSaved: (operation: DepartureOperation) => void;
}) {
  const t = useTranslations("departureMeeting");
  const formId = useId();
  const { id, meeting, departureDate } = operation;
  const mutation = useUpdateDepartureMeeting(reader, id, locale);
  const lastDay = parseISO(departureDate);
  const firstDay = subDays(lastDay, 1);
  const previousDate = format(firstDay, "yyyy-MM-dd");
  const schema = DepartureMeetingSchema.refine(
    ({ date }) => date === departureDate || date === previousDate,
    { path: ["date"] },
  );
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DepartureMeeting>({
    resolver: zodResolver(schema),
    defaultValues: {
      date: meeting?.date ?? departureDate,
      time: meeting?.time ?? "",
      locationName: meeting?.locationName ?? "",
      address: meeting?.address ?? "",
      mapsUrl: meeting?.mapsUrl ?? "",
      contactPhone: meeting?.contactPhone ?? "",
      notes: meeting?.notes ?? "",
    },
  });
  const disabled = mutation.isPending;
  const errorMessage =
    mutation.error instanceof HttpError ? mutation.error.message : "";
  const errorKey = {
    INVALID_DEPARTURE_MEETING_DATE: "invalidDate",
    INVALID_DEPARTURE_MEETING_MAPS_URL: "invalidMaps",
    DEPARTURE_ALREADY_DEPARTED: "departed",
  } as const;

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={handleSubmit((values) =>
        mutation.mutate(values, { onSuccess: onSaved }),
      )}
    >
      <h3 className="font-semibold sm:col-span-2">{t("edit")}</h3>
      <Controller
        name="date"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={formId + "-date"}>{t("date")} *</FieldLabel>
            <FormDatePicker
              id={formId + "-date"}
              label={t("date")}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              disabled={disabled}
              invalid={fieldState.invalid}
              min={firstDay}
              max={lastDay}
            />
            {fieldState.invalid && (
              <FieldError id={formId + "-date-error"}>
                {t("invalidDate")}
              </FieldError>
            )}
          </Field>
        )}
      />
      {inputs.map(({ name, type, required, ...limits }) => {
        const fieldId = formId + "-" + name;
        const invalid = Boolean(errors[name]);

        return (
          <Field key={name} data-invalid={invalid}>
            <FieldLabel htmlFor={fieldId}>
              {t(name)}
              {required ? " *" : ""}
            </FieldLabel>
            <Input
              id={fieldId}
              type={type}
              required={required}
              disabled={disabled}
              aria-invalid={invalid}
              aria-describedby={invalid ? fieldId + "-error" : undefined}
              {...limits}
              {...register(name)}
            />
            {invalid && (
              <FieldError id={fieldId + "-error"}>
                {t(name === "mapsUrl" ? "invalidMaps" : "invalidValue")}
              </FieldError>
            )}
          </Field>
        );
      })}
      <Field className="sm:col-span-2" data-invalid={Boolean(errors.notes)}>
        <FieldLabel htmlFor={formId + "-notes"}>{t("notes")}</FieldLabel>
        <Textarea
          id={formId + "-notes"}
          maxLength={1000}
          disabled={disabled}
          aria-invalid={Boolean(errors.notes)}
          aria-describedby={errors.notes ? formId + "-notes-error" : undefined}
          {...register("notes")}
        />
        {errors.notes && (
          <FieldError id={formId + "-notes-error"}>
            {t("invalidValue")}
          </FieldError>
        )}
      </Field>
      {mutation.isError && (
        <p className="text-destructive sm:col-span-2" role="alert">
          {t(errorKey[errorMessage as keyof typeof errorKey] ?? "saveFailed")}
        </p>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button
          type="button"
          variant="outline"
          onClick={close}
          disabled={disabled}
        >
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={disabled}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
