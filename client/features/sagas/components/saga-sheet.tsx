"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { PageError } from "@/components/shared/page-error";
import { StatusBadge } from "@/components/shared/status-badge";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import {
  SheetDraft,
  SheetCancelButton,
  DashboardSheet,
  DashboardSheetBody,
  DashboardSheetFooter,
  DashboardSheetHeader,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

import { OperationProgress } from "./operation-progress";
import {
  useGetSaga,
  useInterveneSaga,
  useOperationProgress,
} from "../sagas.queries";
import {
  SagaDecisionSchema,
  type SagaDecision,
  type SagaDetail,
} from "../sagas.schema";

const tones = {
  pending: "neutral",
  running: "info",
  waiting: "warning",
  skipped: "neutral",
  succeeded: "success",
  failed: "error",
  reconciling: "error",
  verifying: "info",
  compensating: "info",
  compensated: "warning",
  compensation_failed: "error",
} as const;

function ProgressBadge({ status }: { status: keyof typeof tones }) {
  const t = useTranslations("sagas");

  return (
    <StatusBadge tone={tones[status]}>{t("progress." + status)}</StatusBadge>
  );
}

function StepHistory({ step }: { step: SagaDetail["steps"][number] }) {
  const t = useTranslations("sagas");

  return (
    <li className="grid gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">{t("steps." + step.name)}</h4>
        <ProgressBadge status={step.status} />
      </div>
      <p className="text-sm text-muted-foreground">
        <span>{step.service}</span> · {t("attempts", { count: step.attempts })}
      </p>
      {step.compensationStatus && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {t("compensate")} ·{" "}
          {t("attempts", { count: step.compensationAttempts ?? 0 })}
          <ProgressBadge status={step.compensationStatus} />
        </div>
      )}
      {step.history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">
            {t("history")}
          </summary>
          <ol className="mt-2 grid gap-2 border-s ps-3">
            {step.history.map((event, index) => (
              <li key={index}>
                <time className="text-muted-foreground" dateTime={event.at}>
                  {formatDateTime(event.at)}
                </time>
                {" · "}
                {t(event.direction)} {event.attempt > 0 && "#" + event.attempt}
                {" · "}
                {t("progress." + event.status)}
                {event.error && (
                  <p className="text-destructive">
                    {t("errors." + event.error)}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  );
}

function SagaActions({
  run,
  permissions,
  onClose,
}: {
  run: SagaDetail;
  permissions: string[];
  onClose: () => void;
}) {
  const t = useTranslations("sagas");
  const access = usePagePermissions("sagas", permissions);
  const mutation = useInterveneSaga(run.id);
  const [action, setAction] = useState<SagaDecision["action"]>();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(SagaDecisionSchema.pick({ reason: true })),
    defaultValues: { reason: "" },
  });
  const target = run.target;

  if (
    !target ||
    !access.can(target.action === "retry" ? "saga.retry" : "saga.resolve")
  ) {
    return <DashboardSheetFooter onClose={onClose} />;
  }

  const label =
    target.direction === "compensate" && target.action === "retry"
      ? t("retryCompensation")
      : t(target.action);
  const outcome =
    target.outcome &&
    t("observed", { outcome: t("progress." + target.outcome) });

  if (!action) {
    return (
      <DashboardSheetFooter
        onClose={onClose}
        start={outcome && <span className="text-sm">{outcome}</span>}
      >
        <Button
          type="button"
          variant={outcome ? "outline" : "default"}
          onClick={() => setAction(target.action)}
        >
          {label}
        </Button>
        {outcome && (
          <Button type="button" onClick={() => setAction("confirm")}>
            {t("confirm")}
          </Button>
        )}
      </DashboardSheetFooter>
    );
  }

  const submit = handleSubmit(async ({ reason }) => {
    try {
      await mutation.mutateAsync({
        action,
        step: target.step,
        direction: target.direction,
        revision: run.revision,
        reason,
      });
      setAction(undefined);
    } catch (error) {
      const stale = error instanceof HttpError && error.status === 409;

      if (stale) {
        setAction(undefined);
      }

      toast.add({ type: "error", title: t(stale ? "stale" : "failure") });
    }
  });

  return (
    <form
      className="sticky bottom-0 z-10 grid gap-3 border-t bg-popover px-5 pt-4"
      onSubmit={submit}
      noValidate
    >
      <SheetDraft dirty={isDirty} />
      <p className="text-sm font-medium">
        {t("steps." + target.step)} · {t(target.direction)}
        {action === "confirm" && " · " + outcome}
      </p>
      <Field data-invalid={!!errors.reason}>
        <FieldLabel htmlFor="saga-reason">
          {t("reason")}{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </FieldLabel>
        <Textarea
          id="saga-reason"
          {...register("reason")}
          required
          maxLength={500}
          aria-invalid={!!errors.reason}
        />
        {errors.reason && <FieldError>{t("requiredReason")}</FieldError>}
      </Field>
      <DashboardSheetFooter>
        <SheetCancelButton
          type="button"
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => {
            reset();
            setAction(undefined);
          }}
        >
          {t("cancel")}
        </SheetCancelButton>
        <Button type="submit" disabled={mutation.isPending}>
          {action === "confirm" ? t("confirm") : label}
        </Button>
      </DashboardSheetFooter>
    </form>
  );
}

export function SagaSheet({
  id,
  readerId,
  readerRoleId,
  permissions,
  canViewBooking,
  onOpen,
  onClose,
}: {
  id: string;
  readerId: string;
  readerRoleId: string;
  permissions: string[];
  canViewBooking: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("sagas");
  const dashboard = useTranslations("dashboard");
  const progress = useOperationProgress(
    "sagas",
    id,
    { actorId: readerId, roleId: readerRoleId },
    permissions,
  );
  const query = useGetSaga(readerId, readerRoleId, id, canViewBooking);
  const run = query.isSuccess ? query.data : undefined;
  const children = run?.children ?? [];
  const done = children.filter(({ status }) => status === "succeeded").length;

  function bookingLink(bookingId?: string) {
    if (canViewBooking && bookingId) {
      return (
        <DashboardRecordLink href={`/dashboard/bookings?record=${bookingId}`}>
          {t("booking")}
        </DashboardRecordLink>
      );
    }
  }

  return (
    <DashboardSheet onClose={onClose}>
      <DashboardSheetHeader
        description={dashboard("nav.sagas")}
        title={run ? t("names." + run.name) : dashboard("detail")}
        badge={run && <ProgressBadge status={run.status} />}
      />
      <DashboardSheetBody>
        {query.isPending && <p role="status">{t("loading")}</p>}
        {query.isError && (
          <PageError
            className="min-h-64"
            status={
              query.error instanceof HttpError ? query.error.status : undefined
            }
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        )}
        {run && (
          <>
            <OperationProgress items={progress.data} />
            <DetailList
              items={[
                {
                  label: t("runId"),
                  value: (
                    <span className="font-mono text-xs select-all">
                      {run.id}
                    </span>
                  ),
                },
                {
                  label: t("fields.references"),
                  value: (
                    <div className="grid gap-1">
                      {run.references.join(" · ") || "—"}
                      {bookingLink(run.bookingId)}
                    </div>
                  ),
                },
                { label: t("startedAt"), value: formatDateTime(run.startedAt) },
                {
                  label: t("fields.updatedAt"),
                  value: formatDateTime(run.updatedAt),
                },
                ...(run.parentId
                  ? [
                      {
                        label: t("parent"),
                        value: (
                          <SheetCancelButton
                            variant="ghost"
                            type="button"
                            className="font-mono text-xs hover:text-table-action focus-visible:text-table-action"
                            onClick={() => onOpen(run.parentId!)}
                          >
                            {run.parentId}
                          </SheetCancelButton>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {run.name === "DepartureCancellationSaga" && (
              <section className="grid gap-2">
                <h3 className="font-semibold">
                  {t("children", { done, total: children.length })}
                </h3>
                <ul className="divide-y rounded-lg border px-3">
                  {children.map((child) => (
                    <li
                      key={child.id}
                      className="flex flex-wrap items-center gap-3 py-3 text-sm"
                    >
                      <SheetCancelButton
                        variant="ghost"
                        type="button"
                        className="me-auto grid gap-1 text-start font-medium hover:text-table-action focus-visible:text-table-action"
                        onClick={() => onOpen(child.id)}
                      >
                        {child.references[0]}
                        <span className="font-mono text-xs text-muted-foreground">
                          {child.id}
                        </span>
                      </SheetCancelButton>
                      <ProgressBadge status={child.status} />
                      {bookingLink(child.bookingId)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="grid gap-2">
              <h3 className="font-semibold">{t("timeline")}</h3>
              <ol className="grid gap-2">
                {run.steps.map((step) => (
                  <StepHistory key={step.name} step={step} />
                ))}
              </ol>
            </section>
            {run.signalTraces.length > 0 && (
              <section className="grid gap-2">
                <h3 className="font-semibold">{t("signals")}</h3>
                {run.signalTraces.map((signal, index) => (
                  <p key={index} className="text-sm">
                    {formatDateTime(signal.receivedAt)} ·{" "}
                    {t("steps." + signal.step)} · {t(signal.reason)} ·{" "}
                    {t("progress." + signal.status)}
                  </p>
                ))}
              </section>
            )}
            <section className="grid gap-2">
              <h3 className="font-semibold">{t("interventions")}</h3>
              {!run.interventions.length && (
                <p className="text-sm text-muted-foreground">
                  {t("noInterventions")}
                </p>
              )}
              {run.interventions.map((event, index) => (
                <article
                  key={index}
                  className="grid gap-1 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]"
                >
                  <p className="font-medium">
                    {t(event.action)} · {t("steps." + event.step)} ·{" "}
                    {t(event.direction)} ·{" "}
                    {event.outcome
                      ? t("progress." + event.outcome)
                      : t("queued")}
                  </p>
                  <p className="text-muted-foreground">
                    {formatDateTime(event.at)} · {event.actor}
                  </p>
                  <p>{event.reason}</p>
                </article>
              ))}
            </section>
          </>
        )}
      </DashboardSheetBody>
      {run ? (
        <SagaActions
          key={run.revision}
          run={run}
          permissions={permissions}
          onClose={onClose}
        />
      ) : (
        <DashboardSheetFooter onClose={onClose} />
      )}
    </DashboardSheet>
  );
}
