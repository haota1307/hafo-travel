"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardEditFooter,
} from "@/features/dashboard/components/dashboard-sheet";

import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLocale, useTranslations, useFormatter } from "next-intl";
import type { z } from "zod";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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

function ProofField({
  change,
  required,
}: {
  required?: boolean;
  change: (proof?: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");

  return (
    <FieldLabel className="flex-col items-start">
      <span>
        {t("proof")}{" "}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </span>
      <Input
        type="file"
        required={required}
        accept="image/png,image/jpeg,application/pdf"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (!file) {
            change();

            return;
          }
          if (
            file.size > 2097152 ||
            !["image/png", "image/jpeg", "application/pdf"].includes(file.type)
          ) {
            change("invalid");

            return;
          }

          const reader = new FileReader();
          change("loading");
          reader.onload = () => change(String(reader.result));
          reader.onerror = () => change("invalid");
          reader.readAsDataURL(file);
        }}
      />
    </FieldLabel>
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
      <div>
        <FieldLabel htmlFor={name + "-date"}>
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
      </div>
      {operators.isError && <p role="alert">{t("error")}</p>}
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
}: TaskProps & {
  assign?: (task: InputTask) => void;
  drafts?: Partial<InputTask>[];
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

  if (!obligations.length && (!assign || !receipts.length)) {
    return null;
  }

  const debts = obligations.filter((item) => item.kind === "debt");
  const money = (value: number) => format.number(value, vndFormatOptions);
  const total = (kind: string) =>
    money(
      obligations
        .filter((item) => item.kind === kind)
        .reduce((sum, item) => sum + item.amountVnd, 0),
    );

  return (
    <section className="space-y-2 rounded-lg border p-3">
      <h4 className="font-medium">
        {t("owed", { count: debts.length })} · {total("debt")}
      </h4>
      <p>
        {t("refund")} · {total("refund")}
      </p>
      {assign &&
        receipts.map(
          ({ transactionId, bookingCode, bookingId, holderId, amountVnd }) => (
            <div
              key={transactionId}
              className="flex flex-wrap items-center gap-2"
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
              {" · "}
              {t("cashReceipt")} · {money(amountVnd)} · {holderId}
              <Button
                type="button"
                variant="outline"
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
            </div>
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
            <div
              className="flex flex-wrap items-center gap-2"
              key={transactionId ?? bookingId}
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
              {transactionId && transactions.canView && (
                <DashboardRecordLink
                  href={dashboardPath("transactions", transactionId)}
                >
                  {transactionId}
                </DashboardRecordLink>
              )}
              {t(kind)} · {money(amountVnd)}
              {assign && !assigned && (
                <Button
                  variant="outline"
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
            </div>
          );
        },
      )}
    </section>
  );
}

export function TaskFields({
  reader,
  id,
  index,
  value,
  onChange,
}: {
  reader: DepartureReader;
  id: string;
  index: number;
  value: InputTask;
  onChange: (value: InputTask) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const manifest = useDepartureManifest(reader, id, useLocale());
  const tasks = useDepartureTasks(reader, id);
  const format = useFormatter();
  const name = "task-" + index;
  const change = (patch: Partial<InputTask>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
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
      <FieldLabel className="flex-col items-start">
        <span>
          {t("content")}{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </span>
        <Textarea
          required
          maxLength={1000}
          value={value.content}
          onChange={(event) => change({ content: event.target.value })}
        />
      </FieldLabel>
      {internal(value.kind) && (
        <FieldLabel className="flex-col items-start">
          <span>
            {t("party")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </span>
          <Input
            required
            maxLength={200}
            value={value.party ?? ""}
            onChange={(event) => change({ party: event.target.value })}
          />
        </FieldLabel>
      )}
      {!automatic(value.kind) && value.kind !== "remittance" && (
        <FieldLabel className="flex-col items-start">
          {t("amount")}
          <Input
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
        </FieldLabel>
      )}
      <ProofField change={(proof) => change({ proof })} />
    </div>
  );
}

type TaskProps = {
  permissions?: string[];
  id: string;
  reader: DepartureReader;
};

function EditTask(props: TaskProps & { task: DepartureTask }) {
  const [editing, setEditing] = useState(false);
  const t = useTranslations("dashboard.departureOperations");

  return editing ? (
    <TaskForm {...props} onCancel={() => setEditing(false)} />
  ) : (
    <Button variant="outline" onClick={() => setEditing(true)}>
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
}: TaskProps & { task: DepartureTask; onCancel: () => void }) {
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
  const [draft, setDraft] = useState<TaskUpdate>({
    taskId: task.id,
    revision: task.revision,
    amountVnd: cost && task.kind !== "remittance" ? task.amountVnd : undefined,
    status: task.status,
    operatorId: task.operatorId,
    dueDate: task.dueDate,
  });
  const change = (patch: Partial<TaskUpdate>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const changed =
    draft.operatorId !== task.operatorId || draft.dueDate !== task.dueDate;
  const finishing = draft.status === "completed";
  const invalid = draft.proof !== undefined && !draft.proof.startsWith("data:");

  return (
    <DashboardSheet onClose={onCancel} pending={mutation.isPending}>
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={t("title")}
      />
      <DashboardSheetBody>
        <form
          className="flex grow shrink-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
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
          <div className="grid gap-3 sm:grid-cols-2">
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
              <FieldLabel className="flex-col items-start">
                <span>
                  {t("amount")}{" "}
                  {finishing && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
                </span>
                <Input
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
              </FieldLabel>
            )}
            {changed && (
              <FieldLabel className="flex-col items-start">
                <span>
                  {t("reason")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </span>
                <Textarea
                  required
                  maxLength={1000}
                  value={draft.reason ?? ""}
                  onChange={(event) => change({ reason: event.target.value })}
                />
              </FieldLabel>
            )}
            {finishing && (
              <FieldLabel className="flex-col items-start">
                <span>
                  {t("result")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </span>
                <Textarea
                  required
                  maxLength={1000}
                  value={draft.result ?? ""}
                  onChange={(event) => change({ result: event.target.value })}
                />
              </FieldLabel>
            )}
            <ProofField
              required={cost && finishing}
              change={(proof) => change({ proof })}
            />
            {(mutation.isError || draft.proof === "invalid") && (
              <p role="alert">{t("error")}</p>
            )}
          </div>
          <DashboardEditFooter
            onCancel={onCancel}
            pending={mutation.isPending}
            disabled={
              invalid ||
              !draft.operatorId ||
              !draft.dueDate ||
              (changed && !draft.reason?.trim()) ||
              (finishing &&
                cost &&
                (!draft.proof ||
                  !canComplete ||
                  (task.kind === "remittance" &&
                    draft.operatorId === reader.actorId))) ||
              (finishing && !draft.result?.trim())
            }
          />
        </form>
      </DashboardSheetBody>
    </DashboardSheet>
  );
}

function AddTask({ reader, id, permissions }: TaskProps) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const [draft, setDraft] = useState<InputTask>();
  const save = useAddTask(reader, id);
  const nav = useTranslations("dashboard.nav");

  function cancel() {
    save.reset();
    setDraft(undefined);
  }

  if (!draft) {
    return (
      <>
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
          {t("add")}
        </Button>
        <ObligationSummary
          reader={reader}
          id={id}
          permissions={permissions}
          assign={setDraft}
        />
      </>
    );
  }

  return (
    <DashboardSheet onClose={cancel} pending={save.isPending}>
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
              save.mutate(draft, { onSuccess: () => setDraft(undefined) });
            }
          }}
        >
          <TaskFields
            reader={reader}
            id={id}
            index={0}
            value={draft}
            onChange={setDraft}
          />
          {save.isError && <p role="alert">{t("error")}</p>}
          <DashboardEditFooter
            pending={save.isPending}
            disabled={!taskInput.safeParse(draft).success}
            onCancel={cancel}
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
  const bookings = usePagePermissions("bookings", permissions ?? []);
  const transactions = usePagePermissions("transactions", permissions ?? []);
  const query = useDepartureTasks(reader, id);
  const tasks = query.data?.items ?? [];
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

  return (
    <section className="space-y-3">
      {completed && canEdit ? (
        <AddTask reader={reader} id={id} permissions={permissions} />
      ) : (
        <ObligationSummary reader={reader} id={id} permissions={permissions} />
      )}
      <h3 className="font-semibold">
        {t("title")} ·{" "}
        {tasks.filter((task) => task.status === "completed").length}/
        {tasks.length}
      </h3>
      {taskInput.shape.kind.options
        .filter((kind) => !automatic(kind))
        .map((kind) => {
          const amounts = tasks.filter(
            (item) => item.kind === kind && item.amountVnd !== undefined,
          );

          return (
            amounts.length > 0 && (
              <p key={kind}>
                {t(kind)} ·{" "}
                {money(
                  amounts.reduce((sum, item) => sum + (item.amountVnd ?? 0), 0),
                )}
              </p>
            )
          );
        })}
      {download.isError && <p role="alert">{t("error")}</p>}
      {tasks.map((task) => (
        <article
          className="space-y-3 rounded-lg border p-4 break-words"
          key={task.id}
        >
          <h4 className="font-medium">
            {t(task.kind)} · {t(task.status)}{" "}
            {task.overdue && (
              <span className="text-destructive">{t("overdue")}</span>
            )}
          </h4>
          {task.party && (
            <p>
              {t("party")} · {task.party}
            </p>
          )}
          {task.holderId && (
            <p>
              {t("cashReceipt")} · {accounts.label(task.holderId)}
            </p>
          )}
          <p>{task.content}</p>
          <p>
            {task.operatorName} · {formatDateOnly(task.dueDate)}{" "}
            {task.amountVnd !== undefined && money(task.amountVnd)}
          </p>
          {task.bookingId && (
            <p>
              {t("booking")} ·{" "}
              <DashboardRecordLink
                href={
                  bookings.canView
                    ? dashboardPath("bookings", task.bookingId)
                    : undefined
                }
              >
                {task.bookingId}
              </DashboardRecordLink>
              {task.transactionId && transactions.canView && (
                <>
                  {" "}
                  ·{" "}
                  <DashboardRecordLink
                    href={dashboardPath("transactions", task.transactionId)}
                  >
                    {task.transactionId}
                  </DashboardRecordLink>
                </>
              )}
            </p>
          )}
          {task.result && (
            <p>
              {t("result")} · {resultText(task.kind, task.result)}
            </p>
          )}
          <details>
            <summary>{t("history")}</summary>
            {task.history.map((entry, index) => (
              <p key={index} className="py-1 text-sm">
                {formatDateTime(entry.occurredAt)} ·{" "}
                {accounts.label(entry.actorUserId)} · {t(entry.status)} ·{" "}
                {entry.operatorName} · {formatDateOnly(entry.dueDate)}{" "}
                {entry.amountVnd !== undefined && money(entry.amountVnd)}{" "}
                {entry.reason} {resultText(task.kind, entry.result)}
                {entry.proofId && (
                  <Button
                    type="button"
                    variant="link"
                    disabled={download.isPending}
                    onClick={() => {
                      if (entry.proofId) {
                        download.mutate(entry.proofId);
                      }
                    }}
                  >
                    {t("download")}
                  </Button>
                )}
              </p>
            ))}
          </details>
          {canEdit && task.status !== "completed" && (
            <EditTask
              permissions={permissions}
              key={task.revision}
              task={task}
              id={id}
              reader={reader}
            />
          )}
        </article>
      ))}
    </section>
  );
}
