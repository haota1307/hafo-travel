"use client";

import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Download, Plus } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useLocale, useTranslations, useFormatter } from "next-intl";
import { FieldError } from "@/components/ui/field";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useAccountNames } from "@/features/users/use-account-names";
import { vndFormatOptions } from "@/lib/utils";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
import {
  useDepartureTasks,
  useDownloadProof,
  useDepartureManifest,
} from "../departure-operations.queries";
import type { TaskInput } from "../departure-operations.schema";
import { isAutomaticTask } from "./task-fields";
import { EditTask, AddTask } from "./task-forms";
import { ObligationSummary } from "./obligation-summary";

const taskStatusTone = {
  pending: "neutral",
  processing: "info",
  completed: "success",
} as const;

type TaskProps = {
  permissions?: string[];
  id: string;
  reader: DepartureReader;
};

export function DepartureTasks({
  completed,
  permissions,
  reader,
  id,
  canEdit,
}: TaskProps & { canEdit: boolean; completed: boolean }) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const format = useFormatter();
  const locale = useLocale();
  const [draft, setDraft] = useState<TaskInput>();
  const bookings = usePagePermissions("bookings", permissions ?? []);
  const transactions = usePagePermissions("transactions", permissions ?? []);
  const query = useDepartureTasks(reader, id);
  const tasks = query.data?.items ?? [];
  const selected = useSearchParams()?.get("task");
  const selectedTask = tasks.find((task) => task.id === selected)?.id;
  const active = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    if (selectedTask) {
      active.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedTask]);

  const bookingCodes = new Map(
    [
      ...(query.data?.obligations ?? []),
      ...(query.data?.cashReceipts ?? []),
    ].map(({ bookingId, bookingCode }) => [bookingId, bookingCode]),
  );
  const manifest = useDepartureManifest(
    reader,
    id,
    locale,
    tasks.some((task) => task.bookingId && !bookingCodes.has(task.bookingId)),
  );

  for (const { bookingId, bookingCode } of manifest.data ?? []) {
    bookingCodes.set(bookingId, bookingCode);
  }

  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions ?? [],
    tasks.flatMap((task) => [
      task.holderId,
      ...task.history.map((entry) => entry.actorUserId),
    ]),
  );
  const download = useDownloadProof(id);
  const resultText = (kind: TaskInput["kind"], result?: string) => {
    if (kind === "remittance" && result === "receipt_voided") {
      return t("receiptVoided");
    }

    return result && isAutomaticTask(kind) ? t("settled") : result;
  };
  const money = (value: number) => format.number(value, vndFormatOptions);

  if (query.isError) {
    return <p role="alert">{t("error")}</p>;
  }
  if (
    query.isPending ||
    (!completed && !tasks.length && !query.data?.obligations?.length)
  ) {
    return <p>{query.isPending ? t("loading") : t("empty")}</p>;
  }

  const canAdd = completed && canEdit;
  const doneCount = tasks.filter((task) => task.status === "completed").length;
  const orderedTasks = tasks.toSorted(
    (a, b) =>
      Number(a.status === "completed") - Number(b.status === "completed") ||
      Number(b.overdue) - Number(a.overdue) ||
      a.dueDate.localeCompare(b.dueDate),
  );
  const totals = new Map<TaskInput["kind"], number>();

  for (const task of tasks) {
    if (!isAutomaticTask(task.kind) && task.amountVnd !== undefined) {
      totals.set(task.kind, (totals.get(task.kind) ?? 0) + task.amountVnd);
    }
  }

  return (
    <section className="space-y-4" aria-label={t("title")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t(tasks.length ? "completedCount" : "empty", {
            done: doneCount,
            total: tasks.length,
          })}
        </p>
        {canAdd && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setDraft({
                kind: "complaint",
                operatorId: "",
                dueDate: "",
                content: "",
              })
            }
          >
            <Plus aria-hidden />
            {t("add")}
          </Button>
        )}
      </div>
      {canAdd && draft && (
        <AddTask
          reader={reader}
          id={id}
          draft={draft}
          onChange={setDraft}
          onClose={() => setDraft(undefined)}
        />
      )}
      {orderedTasks.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {orderedTasks.map((task) => {
            const bookingCode =
              task.bookingId && bookingCodes.get(task.bookingId);

            return (
              <li
                key={task.id}
                ref={task.id === selectedTask ? active : undefined}
                aria-current={task.id === selectedTask ? true : undefined}
                className="space-y-2 px-3 py-3 text-sm aria-current:bg-accent sm:px-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="font-semibold">{t(task.kind)}</h3>
                    <StatusBadge tone={taskStatusTone[task.status]}>
                      {t(task.status)}
                    </StatusBadge>
                  </div>
                  {canEdit && task.status !== "completed" && (
                    <EditTask
                      permissions={permissions}
                      key={task.revision}
                      task={task}
                      id={id}
                      reader={reader}
                      accountLabel={accounts.label}
                    />
                  )}
                </div>
                <p className="whitespace-pre-line wrap-anywhere">
                  {task.content}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                  <span>{task.operatorName || t("awaitingAssignment")}</span>
                  <span
                    className={
                      task.overdue ? "font-medium text-destructive" : undefined
                    }
                  >
                    {t(task.overdue ? "overdueSince" : "dueOn", {
                      date: formatDateOnly(task.dueDate),
                    })}
                  </span>
                  {task.amountVnd !== undefined && (
                    <span className="font-medium text-foreground tabular-nums">
                      {money(task.amountVnd)}
                    </span>
                  )}
                  {task.bookingId && (bookingCode || bookings.canView) && (
                    <DashboardRecordLink
                      href={
                        bookings.canView
                          ? dashboardPath("bookings", task.bookingId)
                          : undefined
                      }
                    >
                      {bookingCode || t("openBooking")}
                    </DashboardRecordLink>
                  )}
                  {task.transactionId && transactions.canView && (
                    <DashboardRecordLink
                      href={dashboardPath("transactions", task.transactionId)}
                    >
                      {t("transaction")}
                    </DashboardRecordLink>
                  )}
                </div>
                <dl className="grid gap-1 text-muted-foreground empty:hidden">
                  {task.party && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt>{t("party")}</dt>
                      <dd className="wrap-anywhere text-foreground">
                        {task.party}
                      </dd>
                    </div>
                  )}
                  {task.holderId && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt>{t("cashHolder")}</dt>
                      <dd className="wrap-anywhere text-foreground">
                        {accounts.label(task.holderId)}
                      </dd>
                    </div>
                  )}
                  {task.result && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt>{t("result")}</dt>
                      <dd className="wrap-anywhere text-foreground">
                        {resultText(task.kind, task.result)}
                      </dd>
                    </div>
                  )}
                </dl>
                {task.history.length > 0 && (
                  <details className="group text-muted-foreground">
                    <summary className="flex w-fit cursor-pointer list-none items-center gap-1 hover:text-foreground [&::-webkit-details-marker]:hidden">
                      <ChevronRight
                        className="size-4 group-open:rotate-90"
                        aria-hidden
                      />
                      {t("history")}
                    </summary>
                    <ul className="ms-2 mt-2 space-y-2 border-s ps-3">
                      {task.history.map((entry, index) => (
                        <li key={index} className="space-y-1 wrap-anywhere">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <time dateTime={entry.occurredAt}>
                              {formatDateTime(entry.occurredAt)}
                            </time>
                            <span>{accounts.label(entry.actorUserId)}</span>
                            <StatusBadge tone={taskStatusTone[entry.status]}>
                              {t(entry.status)}
                            </StatusBadge>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            <span>{entry.operatorName}</span>
                            <span>
                              {t("dueOn", {
                                date: formatDateOnly(entry.dueDate),
                              })}
                            </span>
                            {entry.amountVnd !== undefined && (
                              <span>{money(entry.amountVnd)}</span>
                            )}
                          </div>
                          {entry.reason && <p>{entry.reason}</p>}
                          {entry.result && (
                            <p>{resultText(task.kind, entry.result)}</p>
                          )}
                          {entry.proofId && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={download.isPending}
                              onClick={() => {
                                if (entry.proofId) {
                                  download.mutate(entry.proofId);
                                }
                              }}
                            >
                              <Download aria-hidden />
                              {t("download")}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {download.isError && <FieldError>{t("proofDownloadError")}</FieldError>}
      <ObligationSummary
        reader={reader}
        id={id}
        permissions={permissions}
        assign={canAdd ? setDraft : undefined}
        collapsed={tasks.length > 0}
      />
      {totals.size > 0 && (
        <dl
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"
          aria-label={t("totalsByKind")}
        >
          {Array.from(totals, ([kind, amount]) => (
            <div key={kind} className="flex flex-wrap gap-x-2">
              <dt>{t(kind)}</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {money(amount)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
