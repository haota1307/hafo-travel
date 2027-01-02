"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { Button } from "@/components/ui/button";
import { useLocale, useTranslations, useFormatter } from "next-intl";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { vndFormatOptions } from "@/lib/utils";
import {
  useDepartureTasks,
  useDepartureOperators,
  useDepartureManifest,
} from "../departure-operations.queries";
import { taskInput, type TaskInput } from "../departure-operations.schema";

const proofTypes = ["image/png", "image/jpeg", "application/pdf"];
const proofMaxBytes = 2 * 1024 * 1024;

export function ProofField({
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

export function Assignment({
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
  change: (update: Partial<Pick<TaskInput, "operatorId" | "dueDate">>) => void;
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

export function isInternalCost(kind: TaskInput["kind"]) {
  return ["supplier", "advance", "reimbursement", "remittance"].includes(kind);
}

export function isAutomaticTask(kind: TaskInput["kind"]) {
  return ["debt", "refund", "reconciliation"].includes(kind);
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
  value: TaskInput;
  onChange: (value: TaskInput) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const manifest = useDepartureManifest(reader, id, useLocale());
  const tasks = useDepartureTasks(reader, id);
  const format = useFormatter();
  const name = "task-" + index;
  const change = (patch: Partial<TaskInput>) =>
    onChange({ ...value, ...patch });

  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      {isAutomaticTask(value.kind) || value.kind === "remittance" ? (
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
                  !isAutomaticTask(kind) &&
                  kind !== "remittance" &&
                  (!isInternalCost(kind) ||
                    tasks.data?.cashReceipts !== undefined),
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
      {isInternalCost(value.kind) && (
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
      {!isAutomaticTask(value.kind) && value.kind !== "remittance" && (
        <Field className="min-w-0 gap-1.5">
          <FieldLabel className="leading-5" htmlFor={name + "-amount"}>
            {t("amount")}
          </FieldLabel>
          <Input
            id={name + "-amount"}
            type="number"
            min={isInternalCost(value.kind) ? 1 : 0}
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
