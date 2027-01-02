"use client";

import {
  SheetCancelButton,
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { formatDateTime } from "@/lib/format-date-time";
import { DepartureReopen } from "./departure-reopen";
import { TaskFields } from "./task-fields";
import { ObligationSummary } from "./obligation-summary";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import {
  useCompleteDeparture,
  useDepartureTasks,
} from "../departure-operations.queries";
import {
  DepartureCompletionSchema,
  DepartureCompletionHistorySchema,
  type DepartureOperation,
} from "../departure-operations.schema";

const safetyFields = [
  "collectionsRecorded",
  "cashReceipted",
  "returned",
  "passengersAccountedFor",
  "safetyControlled",
  "emergenciesReceived",
] as const;
const textFields = [
  "dateReason",
  "description",
  "exceptions",
  "notes",
] as const;
const formSchema = DepartureCompletionSchema.omit({
  actualReturnAt: true,
}).extend({ date: z.iso.date(), time: z.string().regex(/^\d{2}:\d{2}$/) });

export function DepartureCompletion({
  permissions,
  reader,
  operation,
  canEdit,
}: {
  permissions?: string[];
  reader: DepartureReader;
  operation: DepartureOperation;
  canEdit: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.completion");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const nav = useTranslations("dashboard.nav");

  if (operation.operationStatus === "completed") {
    return canEdit ? (
      <DepartureReopen reader={reader} id={operation.id} completion />
    ) : null;
  }

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h3 className="font-semibold">{t("title")}</h3>
      <p>
        {t("attendance", {
          total: operation.confirmedSeats,
          present: operation.presentPassengers ?? 0,
          absent: operation.absentPassengers ?? 0,
        })}
      </p>
      {operation.expectedReturnDate && (
        <p>
          {t("expected")} · {operation.expectedReturnDate}
        </p>
      )}
      {operation.returnOverdue && (
        <p role="alert" className="text-destructive">
          {t("overdue")}
        </p>
      )}
      {canEdit &&
        (editing ? (
          <DashboardSheet onClose={() => setEditing(false)} pending={pending}>
            <DashboardSheetHeader
              title={t("title")}
              description={nav("departure-operations")}
            />
            <DashboardSheetBody>
              <DepartureCompletionForm
                onPendingChange={setPending}
                reader={reader}
                permissions={permissions}
                operation={operation}
                onCancel={() => setEditing(false)}
              />
            </DashboardSheetBody>
          </DashboardSheet>
        ) : (
          <Button variant="outline" onClick={() => setEditing(true)}>
            {t("title")}
          </Button>
        ))}
    </section>
  );
}

export function DepartureCompletionForm({
  reader,
  operation,
  permissions,
  onCancel,
  onPendingChange,
}: {
  onPendingChange?: (pending: boolean) => void;
  reader: DepartureReader;
  operation: DepartureOperation;
  permissions?: string[];
  onCancel: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.completion");
  const actions = useTranslations("dashboard.departureOperations");
  const mutation = useCompleteDeparture(reader, operation.id);
  const {
    register,
    control,
    handleSubmit,
    formState: { isDirty, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      date: "",
      time: "",
      collectionsRecorded: false,
      cashReceipted: false,
      hasShortage: false,
      completionRevision: "",
      returned: false,
      passengersAccountedFor: false,
      safetyControlled: false,
      emergenciesReceived: false,
    },
  });
  const tasks = useFieldArray({ control, name: "tasks" });
  const taskText = useTranslations("dashboard.departureOperations.tasks");
  const values = useWatch({ control });
  const review = useDepartureTasks(reader, operation.id);
  const transactions = usePagePermissions("transactions", permissions ?? []);
  const revision = review.data?.completionRevision;
  const drafts = values.tasks ?? [];
  const assigned = [...(review.data?.items ?? []), ...drafts];
  const missing =
    (review.data?.needsHandover && !review.data.obligations) ||
    review.data?.obligations?.some(
      (o) =>
        !assigned.some(
          (task) =>
            task.kind === o.kind &&
            task.bookingId === o.bookingId &&
            task.transactionId === o.transactionId &&
            task.amountVnd === o.amountVnd,
        ),
    ) ||
    review.data?.cashReceipts?.some(
      (r) =>
        !assigned.some(
          (task) =>
            task.kind === "remittance" &&
            task.transactionId === r.transactionId &&
            task.amountVnd === r.amountVnd,
        ),
    );
  const shortageBlocked =
    values.hasShortage &&
    (!values.shortageExplanation?.trim() ||
      !values.shortageResolution?.trim() ||
      !values.shortageApproved ||
      !transactions.can("payment.reconcile"));
  const loadingProof = values.tasks?.some((task) => task?.proof === "loading");
  const tooLarge =
    (values.tasks ?? []).reduce(
      (size, task) => size + (task?.proof?.split(",")[1]?.length ?? 0),
      0,
    ) >
    Math.ceil(2097152 / 3) * 4;

  const changedDay = Boolean(
    operation.expectedReturnDate &&
    values.date &&
    operation.expectedReturnDate !== values.date,
  );
  const needsDescription = values.outcome && values.outcome !== "planned";

  return (
    <form
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={handleSubmit(({ date, time, ...input }) => {
        onPendingChange?.(true);
        mutation.mutate(
          {
            ...input,
            actualReturnAt: date + "T" + time + ":00+07:00",
          },
          {
            onSettled: () => onPendingChange?.(false),
            onError: () => {
              void review.refetch();
            },
          },
        );
      })}
    >
      <SheetDraft dirty={isDirty} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="return-date">
            {t("actual")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Controller
            name="date"
            control={control}
            render={({ field }) => (
              <FormDatePicker
                {...field}
                id="return-date"
                label={t("actual")}
                disabled={mutation.isPending}
                invalid={!!errors.date}
              />
            )}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="return-time">
            {t("time")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Input id="return-time" type="time" required {...register("time")} />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend>
          {t("outcome")}{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </legend>
        <Controller
          name="outcome"
          control={control}
          render={({ field }) => (
            <RadioGroup
              aria-label={t("outcome")}
              required
              name={field.name}
              value={field.value ?? null}
              onBlur={field.onBlur}
              onValueChange={field.onChange}
            >
              {DepartureCompletionSchema.shape.outcome.options.map((value) => (
                <FieldLabel key={value}>
                  <RadioGroupItem value={value} />
                  {t(value)}
                </FieldLabel>
              ))}
            </RadioGroup>
          )}
        />
      </fieldset>
      {textFields.map((name) => {
        const required =
          name === "dateReason"
            ? changedDay
            : name === "description" && !!needsDescription;

        return (
          <Field key={name}>
            <FieldLabel htmlFor={name}>
              {t(name)}
              {required && (
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              )}
            </FieldLabel>
            <Textarea
              id={name}
              maxLength={1000}
              required={required}
              {...register(name)}
            />
          </Field>
        );
      })}
      {(!operation.previouslyCompleted || review.data?.needsHandover) && (
        <fieldset
          className="space-y-3"
          disabled={loadingProof || mutation.isPending}
        >
          <legend>{taskText("title")}</legend>
          <ObligationSummary
            id={operation.id}
            reader={reader}
            permissions={permissions}
            drafts={values.tasks}
            assign={(task) => tasks.append(task)}
          />
          {tooLarge && (
            <p role="alert" className="text-destructive">
              {taskText("proofTotalLimit")}
            </p>
          )}
          {tasks.fields.map((task, index) => (
            <div key={task.id} className="space-y-2 rounded-lg border p-3">
              <Controller
                control={control}
                name={`tasks.${index}`}
                render={({ field }) => (
                  <TaskFields
                    id={operation.id}
                    reader={reader}
                    index={index}
                    value={field.value ?? task}
                    onChange={field.onChange}
                    disabled={mutation.isPending}
                  />
                )}
              />
              {!drafts[index]?.operatorId && (
                <p role="alert" className="text-destructive">
                  {t("missingOperator")}
                </p>
              )}
              {!drafts[index]?.dueDate && (
                <p role="alert" className="text-destructive">
                  {t("missingDate")}
                </p>
              )}
              {errors.tasks?.[index] && (
                <p role="alert" className="text-destructive">
                  {taskText("invalid", { index: index + 1 })}
                </p>
              )}
              <Button
                variant="outline"
                type="button"
                onClick={() => tasks.remove(index)}
              >
                {taskText("remove")}
              </Button>
            </div>
          ))}
          {!operation.previouslyCompleted && (
            <Button
              variant="outline"
              type="button"
              onClick={() =>
                tasks.append({
                  kind: "complaint",
                  content: "",
                  operatorId: "",
                  dueDate: "",
                })
              }
            >
              {taskText("add")}
            </Button>
          )}
        </fieldset>
      )}
      {safetyFields.map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <FieldLabel>
              <Checkbox
                checked={field.value}
                onCheckedChange={field.onChange}
                required
              />
              {t(name)}{" "}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </FieldLabel>
          )}
        />
      ))}
      {missing && (
        <p role="alert" className="text-destructive">
          {t("missing")}
        </p>
      )}
      <Controller
        control={control}
        name="hasShortage"
        render={({ field }) => (
          <FieldLabel>
            <Checkbox checked={field.value} onCheckedChange={field.onChange} />
            {t("hasShortage")}
          </FieldLabel>
        )}
      />
      {values.hasShortage && (
        <>
          {(["shortageExplanation", "shortageResolution"] as const).map(
            (name) => (
              <Field key={name}>
                <FieldLabel htmlFor={name}>
                  {t(name)}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
                <Textarea
                  id={name}
                  required
                  maxLength={1000}
                  {...register(name)}
                />
              </Field>
            ),
          )}
          <Controller
            control={control}
            name="shortageApproved"
            render={({ field }) => (
              <FieldLabel>
                <Checkbox
                  checked={!!field.value}
                  disabled={!transactions.can("payment.reconcile")}
                  onCheckedChange={field.onChange}
                />
                {t("shortageApproved")}{" "}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
            )}
          />
          {shortageBlocked && (
            <p role="alert" className="text-destructive">
              {t("blocked")}
            </p>
          )}
        </>
      )}
      <Controller
        control={control}
        name="completionRevision"
        render={({ field }) => (
          <FieldLabel>
            <Checkbox
              disabled={!revision || review.isError}
              checked={!!revision && field.value === revision}
              onCheckedChange={(checked) =>
                field.onChange(checked ? revision : "")
              }
            />
            {t("reviewed")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
        )}
      />
      {(review.isError ||
        (values.completionRevision &&
          values.completionRevision !== revision)) && (
        <p role="alert" className="text-destructive">
          {t("changedReview")}
        </p>
      )}
      {(mutation.isError || Object.keys(errors).length > 0) && (
        <p role="alert" className="text-destructive">
          {t("error")}
        </p>
      )}
      <DashboardSheetFooter>
        <SheetCancelButton
          type="button"
          variant="outline"
          disabled={mutation.isPending || loadingProof}
          onClick={onCancel}
        >
          {actions("cancelEdit")}
        </SheetCancelButton>
        <Button
          type="submit"
          disabled={
            !revision ||
            review.isError ||
            values.completionRevision !== revision ||
            !!missing ||
            !!shortageBlocked ||
            drafts.some((task) => !task.operatorId || !task.dueDate) ||
            mutation.isPending ||
            loadingProof ||
            tooLarge ||
            safetyFields.some((name) => !values[name]) ||
            !values.date ||
            (changedDay && !values.dateReason?.trim()) ||
            !!(needsDescription && !values.description?.trim())
          }
        >
          {t("title")}
        </Button>
      </DashboardSheetFooter>
    </form>
  );
}

export function CompletionHistory({ detailsJson }: { detailsJson: string }) {
  const t = useTranslations("dashboard.departureOperations.completion");
  const details = DepartureCompletionHistorySchema.safeParse(
    JSON.parse(detailsJson),
  );

  if (!details.success) {
    return null;
  }

  return (
    <div className="space-y-1">
      <p>{t(details.data.outcome)}</p>
      <p>
        {t("actual")} · {formatDateTime(details.data.actualReturnAt)}
      </p>
      {(
        [...textFields, "shortageExplanation", "shortageResolution"] as const
      ).map(
        (name) =>
          details.data[name] && (
            <p key={name} className="whitespace-pre-wrap break-words">
              {t(name)} · {details.data[name]}
            </p>
          ),
      )}
    </div>
  );
}
