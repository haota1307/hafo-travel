"use client";

import { useId, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { UserRoundCheck } from "lucide-react";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { bookingSchema } from "@/features/bookings/bookings.schema";
import { BookingStatusBadge } from "@/features/bookings/components/booking-sheet";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useAccountNames } from "@/features/users/use-account-names";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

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

const statusTones = {
  awaiting_contact: "warning",
  awaiting_response: "warning",
  change_requested: "info",
  refund_requested: "info",
  awaiting_refund: "warning",
  review: "error",
  resolved: "success",
} as const;

function CaseStatus({ item }: { item: CancellationCase }) {
  const t = useTranslations("dashboard.departureOperations.cases");

  return (
    <StatusBadge tone={statusTones[item.status]}>
      {t(item.outcome ?? item.status)}
    </StatusBadge>
  );
}

export function CancellationCases({
  permissions = [],
  reader,
  departureId,
  canEdit,
  openBooking,
}: {
  reader: DepartureReader;
  permissions?: string[];
  departureId?: string;
  canEdit: boolean;
  openBooking?: (id: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.cases");
  const common = useTranslations("template");
  const dashboard = useTranslations("dashboard");
  const booking = useTranslations("dashboard.booking");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const { list, update } = useCancellationCases(reader, departureId);
  const operators = useDepartureOperators(reader, canEdit);
  const [operator, setOperator] = useState("");
  const [active, setActive] = useState("");
  const dateId = useId();
  const formId = useId();
  const [appointmentDate, setAppointmentDate] = useState("");
  const [choice, setChoice] = useState("");
  const rows = list.data?.items ?? [];
  const current = rows.find((item) => key(item) === active);
  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    current?.history.map((event) => event.actorUserId) ?? [],
  );
  const canContact =
    canEdit &&
    current &&
    current.status !== "resolved" &&
    current.status !== "review";

  function openContact(item: CancellationCase) {
    setActive(key(item));
    setAppointmentDate("");
    setChoice("");
    update.reset();
  }

  function closeContact() {
    setActive("");
    update.reset();
  }

  const columnLabels: Record<string, string> = {
    bookingCode: dashboard("primary.bookings"),
    name: t("name"),
    retainedVnd: t("money"),
    operatorName: t("operator"),
    bookingStatus: booking("status"),
    status: t("status"),
    alerts: t("due"),
  };
  const columns: ColumnDef<CancellationCase>[] = [
    ...(canEdit
      ? [
          createSelectionColumn<CancellationCase>(
            common("selectAll"),
            (row) => common("selectRow") + " · " + row.bookingCode,
          ),
        ]
      : []),
    {
      accessorKey: "bookingCode",
      header: columnLabels.bookingCode,
      enableHiding: false,
      cell: ({ row: { original: item } }) => {
        const label = (
          <>
            <span className="font-medium">{item.bookingCode}</span>
            <span className="text-muted-foreground">{item.departureCode}</span>
          </>
        );

        return openBooking ? (
          <button
            type="button"
            className="inline-flex items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
            onClick={() => openBooking(item.bookingId)}
          >
            {label}
          </button>
        ) : (
          <span className="inline-flex items-baseline gap-2">{label}</span>
        );
      },
    },
    {
      accessorKey: "name",
      header: columnLabels.name,
      meta: { className: "min-w-32 max-w-56 whitespace-normal wrap-anywhere" },
      cell: ({ row }) => (
        <button
          type="button"
          className="text-start font-medium hover:text-table-action focus-visible:text-table-action"
          onClick={() => openContact(row.original)}
        >
          {row.original.name}
        </button>
      ),
    },
    ...(rows.some((row) => row.retainedVnd !== undefined)
      ? [
          {
            accessorKey: "retainedVnd",
            header: columnLabels.retainedVnd,
            cell: ({ row }) =>
              row.original.retainedVnd === undefined
                ? null
                : format.number(row.original.retainedVnd, vndFormatOptions),
          } satisfies ColumnDef<CancellationCase>,
        ]
      : []),
    {
      accessorKey: "operatorName",
      header: columnLabels.operatorName,
    },
    {
      id: "alerts",
      header: columnLabels.alerts,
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
          {row.original.dueAt && formatDateTime(row.original.dueAt)}
          {row.getValue<string[]>("alerts").map((value) => (
            <div key={value} className="text-destructive">
              {t(value)}
            </div>
          ))}
        </>
      ),
    },
    {
      accessorKey: "bookingStatus",
      header: columnLabels.bookingStatus,
      cell: ({ row }) => {
        const status = bookingSchema.shape.status.safeParse(
          row.original.bookingStatus,
        );

        return status.success ? (
          <BookingStatusBadge status={status.data} />
        ) : (
          booking(row.original.bookingStatus)
        );
      },
    },
    {
      accessorKey: "status",
      header: columnLabels.status,
      cell: ({ row }) => <CaseStatus item={row.original} />,
      filterFn: (row, column, values: string[]) =>
        values.includes(row.getValue(column)),
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => <span className="sr-only">{t("history")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu
          container={container}
          label={t("view") + " · " + row.original.bookingCode}
          actions={[{ id: "contact", label: t("view") }]}
          onAction={() => openContact(row.original)}
        />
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
        label={(id) => columnLabels[id] ?? id}
        searchPlaceholder={t("searchPlaceholder")}
        searchHint={t("search")}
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
      {!current && update.isError && (
        <p role="alert" className="text-destructive">
          {t("error")}
        </p>
      )}
      {current && (
        <DashboardSheet
          key={active}
          onClose={closeContact}
          pending={update.isPending}
        >
          <DashboardSheetHeader
            description={t("title")}
            title={current.name + " · " + current.bookingCode}
            badge={<CaseStatus item={current} />}
          />
          <DashboardSheetBody>
            <DetailList
              items={[
                { label: booking("departure"), value: current.departureCode },
                {
                  label: t("operator"),
                  value: current.operatorName ?? t("none"),
                },
                {
                  label: t("due"),
                  value: current.dueAt ? formatDateTime(current.dueAt) : "—",
                },
                ...(current.retainedVnd !== undefined
                  ? [
                      {
                        label: t("money"),
                        value: format.number(
                          current.retainedVnd,
                          vndFormatOptions,
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {current.status === "awaiting_refund" && (
              <p className="text-sm text-muted-foreground">
                {t("refundInstructions")}
              </p>
            )}
            {current.history.length > 0 && (
              <section className="grid gap-2">
                <h3 className="font-semibold">{t("history")}</h3>
                <ol className="divide-y rounded-lg border px-3">
                  {current.history.map((event, index) => (
                    <li className="grid gap-1 py-3 wrap-anywhere" key={index}>
                      <p className="text-muted-foreground">
                        {formatDateTime(event.at)} ·{" "}
                        {event.actorUserId === "system"
                          ? booking("history.system")
                          : accounts.label(event.actorUserId)}
                      </p>
                      <p className="whitespace-pre-wrap">
                        {event.note ?? event.operatorName ?? t("none")}
                      </p>
                      {event.choice && <p>{t(event.choice)}</p>}
                      {event.appointment && (
                        <p>
                          {t("appointment")} ·{" "}
                          {formatDateTime(event.appointment)}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {update.isError && (
              <p role="alert" className="text-destructive">
                {t("error")}
              </p>
            )}
            {canContact && (
              <form
                id={formId}
                className="grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();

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
                <label className="grid gap-2">
                  <span>
                    {t("note")}{" "}
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </span>
                  <Textarea name="note" required maxLength={1000} />
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-2">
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
              </form>
            )}
          </DashboardSheetBody>
          <DashboardSheetFooter
            onClose={closeContact}
            pending={update.isPending}
          >
            {canContact && (
              <Button type="submit" form={formId} disabled={update.isPending}>
                {t("save")}
              </Button>
            )}
          </DashboardSheetFooter>
        </DashboardSheet>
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
      {canEdit && !current && (
        <DataTableBulkActions
          container={container}
          count={selected.length}
          entity={dashboard("bulkEntity", {
            section: "bookings",
            count: selected.length,
          })}
          onClear={() => table.resetRowSelection()}
        >
          <Popover>
            <LabeledTooltip label={t("assign")} portalContainer={container}>
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label={t("assign")}
                  />
                }
              >
                <UserRoundCheck />
              </PopoverTrigger>
            </LabeledTooltip>
            <PopoverContent
              side="top"
              sideOffset={12}
              portalContainer={container}
              aria-label={t("assign")}
            >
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
            </PopoverContent>
          </Popover>
        </DataTableBulkActions>
      )}
    </div>
  );
}
