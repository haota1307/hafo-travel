"use client";

import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardEditFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { formatDateTime } from "@/lib/format-date-time";
import {
  useAddTask,
  useUpdateTask,
  useDownloadProof,
} from "../departure-operations.queries";
import {
  taskInput,
  type TaskInput,
  taskStatus,
  type DepartureTask,
  type TaskUpdate,
} from "../departure-operations.schema";
import {
  TaskFields,
  Assignment,
  ProofField,
  isInternalCost,
  isAutomaticTask,
} from "./task-fields";

type TaskProps = {
  permissions?: string[];
  id: string;
  reader: DepartureReader;
};

type TaskEditProps = TaskProps & {
  task: DepartureTask;
  accountLabel: (id: string) => string;
};

export function EditTask(props: TaskEditProps) {
  const [editing, setEditing] = useState(false);
  const t = useTranslations("dashboard.departureOperations");

  return editing ? (
    <TaskForm {...props} onCancel={() => setEditing(false)} />
  ) : (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => setEditing(true)}
    >
      {t("edit")}
    </Button>
  );
}

function TaskForm({
  onCancel,
  reader,
  id,
  task,
  permissions,
  accountLabel,
}: TaskEditProps & { onCancel: () => void }) {
  const nav = useTranslations("dashboard.nav");
  const t = useTranslations("dashboard.departureOperations.tasks");
  const transactions = usePagePermissions("transactions", permissions ?? []);
  const cost = isInternalCost(task.kind);
  const canComplete =
    !isAutomaticTask(task.kind) &&
    (!cost ||
      (transactions.can("payment.reconcile") &&
        task.holderId !== reader.actorId &&
        (task.kind !== "remittance" || task.operatorId !== reader.actorId)));
  const mutation = useUpdateTask(reader, id);
  const download = useDownloadProof(id);
  const [draft, setDraft] = useState<TaskUpdate>({
    taskId: task.id,
    revision: task.revision,
    amountVnd: cost && task.kind !== "remittance" ? task.amountVnd : undefined,
    status: task.status,
    operatorId: task.operatorId,
    dueDate: task.dueDate,
  });
  const [initialDraft] = useState(draft);
  const change = (patch: Partial<TaskUpdate>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const changed =
    draft.operatorId !== task.operatorId || draft.dueDate !== task.dueDate;
  const finishing = draft.status === "completed";
  const invalid = draft.proof !== undefined && !draft.proof.startsWith("data:");
  const savedProofs = task.history.flatMap((entry) =>
    entry.proofId ? [{ ...entry, proofId: entry.proofId }] : [],
  );
  const cannotSave =
    invalid ||
    !draft.operatorId ||
    !draft.dueDate ||
    (changed && !draft.reason?.trim()) ||
    (finishing &&
      cost &&
      (!draft.proof ||
        !canComplete ||
        (task.kind === "remittance" && draft.operatorId === reader.actorId))) ||
    (finishing && !draft.result?.trim());

  return (
    <DashboardSheet onClose={onCancel} pending={mutation.isPending}>
      <SheetDraft
        dirty={JSON.stringify(draft) !== JSON.stringify(initialDraft)}
      />
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={t("title")}
      />
      <DashboardSheetBody>
        <form
          className="flex grow shrink-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();

            if (cannotSave || mutation.isPending) {
              return;
            }

            mutation.mutate(
              {
                ...draft,
                operatorId:
                  draft.operatorId !== task.operatorId
                    ? draft.operatorId
                    : undefined,
              },
              { onSuccess: onCancel },
            );
          }}
        >
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <Assignment
              reader={reader}
              name={task.id}
              operatorId={draft.operatorId ?? ""}
              dueDate={draft.dueDate ?? ""}
              change={change}
            />
            <FormCombobox
              name={task.id + "-status"}
              label={t("status")}
              options={taskStatus.options
                .filter((status) => status !== "completed" || canComplete)
                .map((status) => ({
                  value: status,
                  label: t(status),
                }))}
              selection={{
                value: draft.status,
                onChange: (status) =>
                  change({ status: taskStatus.parse(status) }),
                onBlur: () => undefined,
                invalid: false,
              }}
            />
            {cost && task.kind !== "remittance" && (
              <Field className="min-w-0 gap-1.5">
                <FieldLabel className="leading-5" htmlFor={task.id + "-amount"}>
                  {t("amount")}{" "}
                  {finishing && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
                </FieldLabel>
                <Input
                  id={task.id + "-amount"}
                  type="number"
                  min={1}
                  required={finishing}
                  value={draft.amountVnd ?? ""}
                  onChange={(event) =>
                    change({
                      amountVnd: event.target.value
                        ? Number(event.target.value)
                        : undefined,
                    })
                  }
                />
              </Field>
            )}
            {changed && (
              <Field className="min-w-0 sm:col-span-2">
                <FieldLabel htmlFor={task.id + "-reason"}>
                  {t("reason")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
                <Textarea
                  id={task.id + "-reason"}
                  required
                  maxLength={1000}
                  value={draft.reason ?? ""}
                  onChange={(event) => change({ reason: event.target.value })}
                />
              </Field>
            )}
            {finishing && (
              <Field className="min-w-0 sm:col-span-2">
                <FieldLabel htmlFor={task.id + "-result"}>
                  {t("result")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
                <Textarea
                  id={task.id + "-result"}
                  required
                  maxLength={1000}
                  value={draft.result ?? ""}
                  onChange={(event) => change({ result: event.target.value })}
                />
              </Field>
            )}
            {savedProofs.length > 0 && (
              <section className="grid min-w-0 gap-2 sm:col-span-2">
                <h3 className="text-sm font-semibold">{t("savedProofs")}</h3>
                <div className="overflow-hidden rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("proofFile")}</TableHead>
                        <TableHead>{t("proofUploader")}</TableHead>
                        <TableHead>{t("proofTime")}</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {savedProofs.map((entry, index) => {
                        const label = t("proofNumber", { number: index + 1 });

                        return (
                          <TableRow key={entry.proofId}>
                            <TableCell>
                              <span className="flex items-center gap-2 font-medium">
                                <FileText
                                  className="size-4 text-muted-foreground"
                                  aria-hidden
                                />
                                {label}
                              </span>
                            </TableCell>
                            <TableCell>
                              {accountLabel(entry.actorUserId)}
                            </TableCell>
                            <TableCell>
                              <time dateTime={entry.occurredAt}>
                                {formatDateTime(entry.occurredAt)}
                              </time>
                            </TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label={t("downloadProof", { name: label })}
                                disabled={download.isPending}
                                onClick={() => download.mutate(entry.proofId)}
                              >
                                <Download aria-hidden />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {download.isError && (
                  <FieldError>{t("proofDownloadError")}</FieldError>
                )}
              </section>
            )}
            <ProofField
              name={task.id + "-proof"}
              required={cost && finishing}
              disabled={mutation.isPending}
              supplement
              change={(proof) => change({ proof })}
            />
            {mutation.isError && (
              <FieldError className="sm:col-span-2">{t("error")}</FieldError>
            )}
          </div>
          <DashboardEditFooter
            onCancel={onCancel}
            pending={mutation.isPending}
            disabled={cannotSave}
          />
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}

export function AddTask({
  reader,
  id,
  draft,
  onChange,
  onClose,
}: TaskProps & {
  draft: TaskInput;
  onChange: (draft: TaskInput) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const [initialDraft] = useState(draft);
  const save = useAddTask(reader, id);
  const nav = useTranslations("dashboard.nav");
  const valid = taskInput.safeParse(draft).success;

  return (
    <DashboardSheet onClose={onClose} pending={save.isPending}>
      <SheetDraft
        dirty={JSON.stringify(draft) !== JSON.stringify(initialDraft)}
      />
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={t("add")}
      />
      <DashboardSheetBody>
        <form
          className="flex grow shrink-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();

            if (!save.isPending && valid) {
              save.mutate(draft, { onSuccess: onClose });
            }
          }}
        >
          <TaskFields
            reader={reader}
            id={id}
            index={0}
            value={draft}
            onChange={onChange}
            disabled={save.isPending}
          />
          {save.isError && <p role="alert">{t("error")}</p>}
          <DashboardEditFooter
            pending={save.isPending}
            disabled={!valid}
            onCancel={onClose}
          />
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}
