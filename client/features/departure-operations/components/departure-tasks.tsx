"use client";

import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardEditFooter,
} from "@/features/dashboard/components/dashboard-sheet";

import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Download, FileText, Plus } from "lucide-react";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useLocale, useTranslations, useFormatter } from "next-intl";
import type { z } from "zod";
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
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useAccountNames } from "@/features/users/use-account-names";
import { vndFormatOptions } from "@/lib/utils";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";

import {
  useDepartureTasks,
  useAddTask,
  useUpdateTask,
  useDownloadProof,
  useDepartureOperators,
  useDepartureManifest,
} from "../departure-operations.queries";
import {
  taskInput,
  taskStatus,
  type DepartureTask,
  type TaskUpdate,
} from "../departure-operations.schema";

type InputTask = z.infer<typeof taskInput>;

const proofTypes = ["image/png", "image/jpeg", "application/pdf"];
const proofMaxBytes = 2 * 1024 * 1024;

const taskStatusTone = {
  pending: "neutral",
  processing: "info",
  completed: "success",
} as const;

function ProofField({
  name,
  change,
  required,
  disabled,
  supplement,
}: {
  name: string;
  required?: boolean;
  disabled?: boolean;
  supplement?: boolean;
  change: (proof?: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<"proofType" | "proofSize" | "proofRead">();
  const reader = useRef<FileReader>(null);
  const applyProof = useRef(change);

  useLayoutEffect(() => {
    applyProof.current = change;
  }, [change]);

  useLayoutEffect(() => {
    return () => reader.current?.abort();
  }, []);

  function select([selected]: File[]) {
    reader.current?.abort();
    setFile(selected);

    if (!proofTypes.includes(selected.type)) {
      setError("proofType");
      change("invalid");

      return;
    }
    if (!selected.size || selected.size > proofMaxBytes) {
      setError("proofSize");
      change("invalid");

      return;
    }

    setError(undefined);
    change("loading");

    const pending = new FileReader();
    reader.current = pending;
    pending.onload = () => {
      applyProof.current(String(pending.result));
    };
    pending.onerror = () => {
      setError("proofRead");
      applyProof.current("invalid");
    };
    pending.readAsDataURL(selected);
  }

  function remove() {
    reader.current?.abort();
    setFile(undefined);
    setError(undefined);
    change();
  }

  return (
    <Field className="min-w-0 sm:col-span-2">
      <FieldLabel htmlFor={name}>
        {t(supplement ? "addProof" : "proof")}{" "}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      <FileDropzone
        id={name}
        title={t("proofDrop")}
        description={t("proofRules")}
        selectLabel={t("proofSelect")}
        accept={proofTypes.join(",")}
        required={required}
        disabled={disabled}
        onFiles={select}
      />
      {file && (
        <div className="flex min-w-0 items-center justify-between gap-2 rounded-md border p-2 text-sm">
          <div className="flex min-w-0 items-center gap-2">
            <FileText
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <div className="min-w-0">
              <p className="wrap-anywhere font-medium">{file.name}</p>
              {error && <FieldError>{t(error)}</FieldError>}
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={remove}
          >
            {t("proofRemove")}
          </Button>
        </div>
      )}
    </Field>
  );
}

function Assignment({
  reader,
  name,
  operatorId,
  dueDate,
  change,
}: {
  reader: DepartureReader;
  name: string;
  operatorId: string;
  dueDate: string;
  change: (update: Partial<Pick<InputTask, "operatorId" | "dueDate">>) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const operators = useDepartureOperators(reader);

  return (
    <>
      <FormCombobox
        name={name + "-operator"}
        label={t("operator")}
        required
        options={(operators.data ?? []).map((item) => ({
          label: item.name,
          value: item.userId,
        }))}
        selection={{
          value: operatorId,
          onChange: (operatorId) => change({ operatorId }),
          onBlur: () => undefined,
          invalid: !operatorId,
        }}
      />
      <Field className="min-w-0 gap-1.5">
        <FieldLabel className="leading-5" htmlFor={name + "-date"}>
          {t("due")}{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </FieldLabel>
        <FormDatePicker
          ref={null}
          onBlur={() => undefined}
          label={t("due")}
          id={name + "-date"}
          value={dueDate}
          onChange={(dueDate) => change({ dueDate })}
          invalid={!dueDate}
          disabled={false}
        />
      </Field>
      {operators.isError && (
        <FieldError className="sm:col-span-2">{t("error")}</FieldError>
      )}
    </>
  );
}

function internal(kind: string) {
  return ["supplier", "advance", "reimbursement", "remittance"].includes(kind);
}

function automatic(kind: string) {
  return ["debt", "refund", "reconciliation"].includes(kind);
}

export function ObligationSummary({
  reader,
  id,
  permissions = [],
  assign,
  drafts = [],
  collapsed = false,
}: TaskProps & {
  assign?: (task: InputTask) => void;
  drafts?: Partial<InputTask>[];
  collapsed?: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const format = useFormatter();
  const tasks = useDepartureTasks(reader, id);
  const bookings = usePagePermissions("bookings", permissions);
  const transactions = usePagePermissions("transactions", permissions);
  const obligations = tasks.data?.obligations ?? [];
  const receipts = (tasks.data?.cashReceipts ?? []).filter(
    (receipt) =>
      ![...(tasks.data?.items ?? []), ...drafts].some(
        (task) => task.transactionId === receipt.transactionId,
      ),
  );
  const holders = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    assign ? receipts.map((receipt) => receipt.holderId) : [],
  );

  if (!obligations.length && (!assign || !receipts.length)) {
    return null;
  }

  const debts = obligations.filter((item) => item.kind === "debt");
  const refunds = obligations.filter((item) => item.kind === "refund");
  const money = (value: number) => format.number(value, vndFormatOptions);

  return (
    <details open={!collapsed} className="group rounded-lg border text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1.5 font-medium">
          <ChevronRight className="size-4 group-open:rotate-90" aria-hidden />
          {t("financialSummary")}
        </span>
        {debts.length > 0 && (
          <span className="text-muted-foreground">
            {t("owed", { count: debts.length })}{" "}
            <strong className="font-medium text-foreground">
              {money(debts.reduce((sum, item) => sum + item.amountVnd, 0))}
            </strong>
          </span>
        )}
        {refunds.length > 0 && (
          <span className="text-muted-foreground">
            {t("refund")}{" "}
            <strong className="font-medium text-foreground">
              {money(refunds.reduce((sum, item) => sum + item.amountVnd, 0))}
            </strong>
          </span>
        )}
      </summary>
      <ul className="divide-y border-t">
        {assign &&
          receipts.map(
            ({
              transactionId,
              bookingCode,
              bookingId,
              holderId,
              amountVnd,
            }) => (
              <li
                key={transactionId}
                className="flex flex-wrap items-center gap-2 px-3 py-2"
              >
                <DashboardRecordLink
                  href={
                    bookings.canView
                      ? dashboardPath("bookings", bookingId)
                      : undefined
                  }
                >
                  {bookingCode}
                </DashboardRecordLink>
                <span className="text-muted-foreground">
                  {t("cashReceiptLabel")}
                </span>
                <span className="tabular-nums">{money(amountVnd)}</span>
                <span className="text-muted-foreground">
                  {holders.label(holderId)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    assign({
                      kind: "remittance",
                      transactionId,
                      bookingId,
                      operatorId: holderId,
                      amountVnd,
                      party: holderId,
                      dueDate: "",
                      content: bookingCode + " · " + t("remittance"),
                    })
                  }
                >
                  {t("remittance")}
                </Button>
              </li>
            ),
          )}
        {obligations.map(
          ({ bookingId, bookingCode, kind, amountVnd, transactionId }) => {
            const assigned = [...(tasks.data?.items ?? []), ...drafts].some(
              (task) =>
                task.kind === kind &&
                task.bookingId === bookingId &&
                task.transactionId === transactionId,
            );

            return (
              <li
                className="flex flex-wrap items-center gap-2 px-3 py-2"
                key={[bookingId, kind, transactionId].join("-")}
              >
                <DashboardRecordLink
                  href={
                    bookings.canView
                      ? dashboardPath("bookings", bookingId)
                      : undefined
                  }
                >
                  {bookingCode}
                </DashboardRecordLink>
                <span className="text-muted-foreground">{t(kind)}</span>
                <span className="tabular-nums">{money(amountVnd)}</span>
                {transactionId && transactions.canView && (
                  <DashboardRecordLink
                    href={dashboardPath("transactions", transactionId)}
                  >
                    {t("transaction")}
                  </DashboardRecordLink>
                )}
                {assign && !assigned && (
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={() =>
                      assign({
                        kind,
                        transactionId,
                        bookingId,
                        amountVnd,
                        operatorId: "",
                        dueDate: "",
                        content: bookingCode + " · " + t(kind),
                      })
                    }
                  >
                    {t("assign")}
                  </Button>
                )}
              </li>
            );
          },
        )}
      </ul>
    </details>
  );
}

export function TaskFields({
  reader,
  id,
  index,
  value,
  onChange,
  disabled,
}: {
  reader: DepartureReader;
  id: string;
  index: number;
  value: InputTask;
  onChange: (value: InputTask) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const manifest = useDepartureManifest(reader, id, useLocale());
  const tasks = useDepartureTasks(reader, id);
  const format = useFormatter();
  const name = "task-" + index;
  const change = (patch: Partial<InputTask>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      {automatic(value.kind) || value.kind === "remittance" ? (
        <p className="sm:col-span-2">
          {t(value.kind)} ·{" "}
          {value.amountVnd !== undefined &&
            format.number(value.amountVnd, vndFormatOptions)}{" "}
          {value.transactionId}
        </p>
      ) : (
        <>
          <FormCombobox
            name={name + "-kind"}
            required
            label={t("kind")}
            options={taskInput.shape.kind.options
              .filter(
                (kind) =>
                  !automatic(kind) &&
                  kind !== "remittance" &&
                  (!internal(kind) || tasks.data?.cashReceipts !== undefined),
              )
              .map((kind) => ({
                value: kind,
                label: t(kind),
              }))}
            selection={{
              value: value.kind,
              onChange: (kind) =>
                change({
                  kind: taskInput.shape.kind.parse(kind),
                  party: undefined,
                }),
              onBlur: () => undefined,
              invalid: false,
            }}
          />
          <FormCombobox
            name={name + "-booking"}
            label={t("booking")}
            options={[
              { value: "", label: t("none") },
              ...(manifest.data ?? []).map((group) => ({
                value: group.bookingId,
                label: group.bookingCode,
              })),
            ]}
            selection={{
              value: value.bookingId ?? "",
              onChange: (bookingId) =>
                change({ bookingId: bookingId || undefined }),
              onBlur: () => undefined,
              invalid: manifest.isError,
            }}
          />
        </>
      )}
      <Assignment
        reader={reader}
        name={name}
        operatorId={value.operatorId}
        dueDate={value.dueDate}
        change={change}
      />
      {internal(value.kind) && (
        <Field className="min-w-0 gap-1.5">
          <FieldLabel className="leading-5" htmlFor={name + "-party"}>
            {t("party")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Input
            id={name + "-party"}
            required
            maxLength={200}
            value={value.party ?? ""}
            onChange={(event) => change({ party: event.target.value })}
          />
        </Field>
      )}
      {!automatic(value.kind) && value.kind !== "remittance" && (
        <Field className="min-w-0 gap-1.5">
          <FieldLabel className="leading-5" htmlFor={name + "-amount"}>
            {t("amount")}
          </FieldLabel>
          <Input
            id={name + "-amount"}
            type="number"
            min={internal(value.kind) ? 1 : 0}
            value={value.amountVnd ?? ""}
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
      <Field className="min-w-0 sm:col-span-2">
        <FieldLabel htmlFor={name + "-content"}>
          {t("content")}{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </FieldLabel>
        <Textarea
          id={name + "-content"}
          required
          maxLength={1000}
          value={value.content}
          onChange={(event) => change({ content: event.target.value })}
        />
      </Field>
      <ProofField
        name={name + "-proof"}
        change={(proof) => change({ proof })}
        disabled={disabled}
      />
    </div>
  );
}

type TaskProps = {
  permissions?: string[];
  id: string;
  reader: DepartureReader;
};

type TaskEditProps = TaskProps & {
  task: DepartureTask;
  accountLabel: (id: string) => string;
};

function EditTask(props: TaskEditProps) {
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
  const cost = internal(task.kind);
  const canComplete =
    !automatic(task.kind) &&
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

function AddTask({
  reader,
  id,
  draft,
  onChange,
  onClose,
}: TaskProps & {
  draft: InputTask;
  onChange: (draft: InputTask) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const [initialDraft] = useState(draft);
  const save = useAddTask(reader, id);
  const nav = useTranslations("dashboard.nav");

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

            if (!save.isPending && taskInput.safeParse(draft).success) {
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
            disabled={!taskInput.safeParse(draft).success}
            onCancel={onClose}
          />
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}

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
  const [draft, setDraft] = useState<InputTask>();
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
  const resultText = (kind: InputTask["kind"], result?: string) => {
    if (kind === "remittance" && result === "receipt_voided") {
      return t("receiptVoided");
    }

    return result && automatic(kind) ? t("settled") : result;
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
  const totals = new Map<InputTask["kind"], number>();

  for (const task of tasks) {
    if (!automatic(task.kind) && task.amountVnd !== undefined) {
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
