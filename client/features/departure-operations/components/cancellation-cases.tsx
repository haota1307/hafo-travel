"use client";

import { useId, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import type { DepartureReader } from "@/features/departures/departures.queries";
import {
  useCancellationCases,
  useDepartureOperators,
} from "../departure-operations.queries";
import {
  caseStatus,
  contactChoice,
  type CancellationCase,
} from "../departure-operations.schema";

const key = (row: CancellationCase) => row.departureId + row.bookingId;

export function CancellationCases({
  reader,
  departureId,
  canEdit,
  openBooking,
}: {
  reader: DepartureReader;
  departureId?: string;
  canEdit: boolean;
  openBooking?: (id: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.cases");
  const common = useTranslations("template");
  const booking = useTranslations("dashboard.booking");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const { list, update } = useCancellationCases(reader, departureId);
  const operators = useDepartureOperators(reader, canEdit);
  const [operator, setOperator] = useState("");
  const [active, setActive] = useState("");
  const dateId = useId();
  const [appointmentDate, setAppointmentDate] = useState("");
  const [choice, setChoice] = useState("");
  const rows = list.data?.items ?? [];
  const current = rows.find((item) => key(item) === active);
  const date = (value: string) =>
    format.dateTime(new Date(value), {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  const columns: ColumnDef<CancellationCase>[] = [
    ...(canEdit
      ? [
          createSelectionColumn<CancellationCase>(
            common("selectAll"),
            (row) => row.bookingCode,
          ),
        ]
      : []),
    {
      accessorKey: "bookingCode",
      header: t("code"),
      cell: ({ row: { original: item } }) => (
        <>
          {openBooking ? (
            <Button
              variant="link"
              className="p-0"
              onClick={() => openBooking(item.bookingId)}
            >
              {item.bookingCode}
            </Button>
          ) : (
            item.bookingCode
          )}
          <div>
            {item.departureCode} · {booking(item.bookingStatus)}
          </div>
        </>
      ),
    },
    { accessorKey: "name", header: t("name") },
    ...(rows.some((row) => row.retainedVnd !== undefined)
      ? [
          {
            accessorKey: "retainedVnd",
            header: t("money"),
            cell: ({ row }) =>
              format.number(row.original.retainedVnd ?? 0, {
                style: "currency",
                currency: "VND",
              }),
          } satisfies ColumnDef<CancellationCase>,
        ]
      : []),
    {
      accessorKey: "operatorName",
      header: t("operator"),
      cell: ({ row }) => row.original.operatorName ?? t("none"),
    },
    {
      accessorKey: "status",
      header: t("status"),
      cell: ({ row }) => t(row.original.outcome ?? row.original.status),
      filterFn: (row, column, values: string[]) =>
        values.includes(row.getValue(column)),
    },
    {
      id: "alerts",
      header: t("due"),
      accessorFn: (item) =>
        [
          item.reconciliationRequired && "review",
          item.overdue && "overdue",
          item.escalation && "escalation",
          item.directContact && "direct",
        ].filter(Boolean),
      filterFn: (row, column, values: string[]) =>
        values.every((value) => row.getValue<string[]>(column).includes(value)),
      cell: ({ row }) => (
        <>
          {row.original.dueAt ? date(row.original.dueAt) : "—"}
          {row.getValue<string[]>("alerts").map((value) => (
            <div key={value} className="text-destructive">
              {t(value)}
            </div>
          ))}
        </>
      ),
    },
    {
      id: "detail",
      header: t("history"),
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setActive(key(row.original));
            setAppointmentDate("");
            setChoice("");
            update.reset();
          }}
        >
          {t("view")}
        </Button>
      ),
    },
  ];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: key,
    globalFilterFn: ({ original: item }, _, search: string) =>
      [item.bookingCode, item.departureCode, item.name, item.operatorName]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  });
  const selected = table
    .getFilteredSelectedRowModel()
    .rows.map(({ original: { departureId, bookingId } }) => ({
      departureId,
      bookingId,
    }));
  const counts = {
    total: list.data?.total,
    pending: list.data?.pending,
    awaiting_refund: list.data?.awaitingRefund,
    resolved: list.data?.resolved,
    overdue: list.data?.overdue,
  };

  if (list.isError) {
    return (
      <Button variant="outline" onClick={() => void list.refetch()}>
        {t("retry")}
      </Button>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      {departureId && list.data && (
        <div className="flex flex-wrap gap-4 text-sm">
          <strong>{t(list.data.completed ? "completed" : "processing")}</strong>
          {Object.entries(counts).map(([label, value]) => (
            <span key={label}>
              {t(label)} <strong>{value}</strong>
            </span>
          ))}
        </div>
      )}
      <DataTableToolbar
        table={table}
        container={container}
        showViewOptions={false}
        label={(id) => id}
        searchPlaceholder={t("search")}
        filters={[
          {
            columnId: "status",
            title: t("status"),
            options: caseStatus.options.map((value) => ({
              value,
              label: t(value),
            })),
          },
          {
            columnId: "alerts",
            title: t("alerts"),
            options: ["review", "overdue", "escalation", "direct"].map(
              (value) => ({
                value,
                label: t(value),
              }),
            ),
          },
        ]}
      />
      {canEdit && selected.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <FormCombobox
            name="operator"
            label={t("operator")}
            disabled={operators.isPending}
            options={[
              { value: "", label: t("none") },
              ...(operators.data ?? []).map((item) => ({
                value: item.userId,
                label: item.name,
              })),
            ]}
            selection={{
              value: operator,
              onChange: setOperator,
              onBlur: () => undefined,
              invalid: operators.isError,
            }}
          />
          <Button
            disabled={update.isPending || !operators.isSuccess}
            onClick={() =>
              update.mutate(
                { cases: selected, operatorId: operator || null },
                { onSuccess: () => table.resetRowSelection() },
              )
            }
          >
            {t("assign")} ({selected.length})
          </Button>
          {operators.isError && (
            <Button onClick={() => void operators.refetch()}>
              {t("retry")}
            </Button>
          )}
        </div>
      )}
      {update.isError && (
        <p role="alert" className="text-destructive">
          {t("error")}
        </p>
      )}
      {current && (
        <section
          className="grid gap-3 rounded-lg border p-4 text-sm"
          key={active}
        >
          <div className="flex items-center justify-between">
            <strong>
              {current.bookingCode} · {current.name} ·{" "}
              {t(current.outcome ?? current.status)}
            </strong>
            <Button variant="ghost" onClick={() => setActive("")}>
              {t("close")}
            </Button>
          </div>
          {current.status === "awaiting_refund" && (
            <p className="text-sm text-muted-foreground">
              {t("refundInstructions")}
            </p>
          )}
          {current.history.map((event, index) => (
            <p className="whitespace-pre-wrap break-words" key={index}>
              {date(event.at)} · {event.actorUserId} ·{" "}
              {event.note ?? event.operatorName ?? t("none")}{" "}
              {event.choice && t(event.choice)}{" "}
              {event.appointment &&
                t("appointment") + " " + date(event.appointment)}
            </p>
          ))}
          {canEdit &&
            current.status !== "resolved" &&
            current.status !== "review" && (
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const time = data.get("time");

                  update.mutate(
                    {
                      bookingId: current.bookingId,
                      departureId: current.departureId,
                      note: String(data.get("note")),
                      appointment:
                        appointmentDate && time
                          ? new Date(
                              appointmentDate + "T" + time + "+07:00",
                            ).toISOString()
                          : undefined,
                      choice: choice ? contactChoice.parse(choice) : undefined,
                    },
                    { onSuccess: () => setActive("") },
                  );
                }}
              >
                <label>
                  {t("note")}{" "}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                  <Textarea name="note" required maxLength={1000} />
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={dateId}>{t("appointment")}</label>
                    <FormDatePicker
                      id={dateId}
                      label={t("appointment")}
                      value={appointmentDate}
                      onChange={setAppointmentDate}
                      onBlur={() => undefined}
                      ref={null}
                      disabled={update.isPending}
                      invalid={false}
                    />
                  </div>
                  {appointmentDate && (
                    <label>
                      {t("appointmentTime")} (GMT+7){" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                      <Input type="time" name="time" required />
                    </label>
                  )}
                </div>
                {current.status !== "awaiting_refund" && (
                  <FormCombobox
                    name="choice"
                    label={t("choice")}
                    options={["", ...contactChoice.options].map((value) => ({
                      value,
                      label: t(
                        value === "refund_requested"
                          ? "cancel"
                          : value || "keep",
                      ),
                    }))}
                    selection={{
                      value: choice,
                      onChange: setChoice,
                      onBlur: () => undefined,
                      invalid: false,
                    }}
                  />
                )}
                <Button
                  className="justify-self-start"
                  disabled={update.isPending}
                >
                  {t("save")}
                </Button>
              </form>
            )}
        </section>
      )}
      <DataTableGrid
        table={table}
        empty={list.isPending ? booking("loading") : booking("empty")}
      />
      <DataTablePagination
        table={table}
        container={container}
        disabled={list.isPending}
      />
    </div>
  );
}
