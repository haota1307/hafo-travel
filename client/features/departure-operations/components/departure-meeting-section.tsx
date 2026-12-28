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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDepartureOperatorField } from "./departure-operator-form";
import { DashboardEditFooter } from "@/features/dashboard/components/dashboard-sheet";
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

export type NoticeStep = "idle" | "prompt" | "compose";

export function DepartureMeetingSection({
  reader,
  operation,
  canNotify,
  noticeStep,
  setNoticeStep,
}: {
  reader: DepartureReader;
  operation: DepartureOperation;
  canNotify: boolean;
  noticeStep: NoticeStep;
  setNoticeStep: (step: NoticeStep) => void;
}) {
  const t = useTranslations("departureMeeting");

  return (
    <section className="grid min-w-0 gap-4">
      <DepartureMeetingDetails meeting={operation.meeting} />
      {canNotify && (
        <AlertDialog
          open={noticeStep === "prompt"}
          onOpenChange={(open) => {
            if (!open && noticeStep === "prompt") {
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
              <AlertDialogAction
                onClick={(event) => {
                  event.preventDefault();
                  setNoticeStep("compose");
                }}
              >
                {t("notifyContinue")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {canNotify && noticeStep === "compose" && (
        <DepartureNotificationForm
          reader={reader}
          id={operation.id}
          departureCode={operation.code}
          kind="meeting_change"
          onCancel={() => setNoticeStep("idle")}
        />
      )}
    </section>
  );
}

export function DepartureOperationForm({
  canEditMeeting,
  onPendingChange,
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
  canEditMeeting: boolean;
  onPendingChange: (pending: boolean) => void;
  onSaved: (scheduleChanged: boolean) => void;
}) {
  const t = useTranslations("departureMeeting");
  const actions = useTranslations("dashboard.departureOperations");
  const [partial, setPartial] = useState(false);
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
    formState: { errors, isDirty, isSubmitting },
  } = useForm<DepartureMeeting>({
    resolver: (values, context, options) => {
      if (!meetingChanged) {
        return { values, errors: {} };
      }

      return zodResolver(schema)(values, context, options);
    },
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
  const disabled = isSubmitting || mutation.isPending;
  const operator = useDepartureOperatorField(reader, operation, disabled);
  const meetingChanged = canEditMeeting && isDirty;
  const blocked =
    disabled || operator.blocked || (!operator.changed && !meetingChanged);

  async function save(values?: DepartureMeeting) {
    if (blocked) {
      return;
    }

    onPendingChange(true);
    mutation.reset();

    try {
      if (operator.changed) {
        await operator.save();
        setPartial(true);
      }

      const saved = values ? await mutation.mutateAsync(values) : undefined;
      onSaved(Boolean(saved?.meetingScheduleChanged));
    } catch {
      return;
    } finally {
      onPendingChange(false);
    }
  }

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
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={handleSubmit((values) =>
        save(meetingChanged ? values : undefined),
      )}
    >
      {operator.field}
      {canEditMeeting && (
        <div className="grid gap-4 sm:grid-cols-2">
          <h3 className="font-semibold sm:col-span-2">{t("edit")}</h3>
          <Controller
            name="date"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={formId + "-date"}>
                  {t("date")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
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
                  {required && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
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
              aria-describedby={
                errors.notes ? formId + "-notes-error" : undefined
              }
              {...register("notes")}
            />
            {errors.notes && (
              <FieldError id={formId + "-notes-error"}>
                {t("invalidValue")}
              </FieldError>
            )}
          </Field>
        </div>
      )}
      {partial && mutation.isError && (
        <p role="alert">{actions("assignmentSaved")}</p>
      )}
      {mutation.isError && (
        <p className="text-destructive sm:col-span-2" role="alert">
          {t(errorKey[errorMessage as keyof typeof errorKey] ?? "saveFailed")}
        </p>
      )}
      <DashboardEditFooter
        pending={disabled}
        disabled={blocked}
        onCancel={close}
      />
    </form>
  );
}
