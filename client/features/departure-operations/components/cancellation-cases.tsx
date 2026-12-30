"use client";

import { useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { ChevronRight, UserRoundCheck } from "lucide-react";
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
import { canReadBookingPayments } from "@/features/bookings/components/booking-payments";
import { BookingStatusBadge } from "@/features/bookings/components/booking-sheet";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useAccountNames } from "@/features/users/use-account-names";
import { Link } from "@/i18n/navigation";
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
  openBooking?: (id: string, mode?: string) => void;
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
  const bookingId = useSearchParams()?.get("booking");
  const [active, setActive] = useState(() =>
    departureId && bookingId ? departureId + bookingId : "",
  );
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const dateId = useId();
  const formId = useId();
  const [note, setNote] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [choice, setChoice] = useState("");
  const items = list.data?.items;
  const rows = useMemo(
    () =>
      (items ?? []).toSorted((a, b) => Number(b.overdue) - Number(a.overdue)),
    [items],
  );
  const current = rows.find((item) => key(item) === active);
  const bookings = usePagePermissions("bookings", permissions);
  const refunds = usePagePermissions("refunds", permissions);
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
  const awaitingRefund = current?.status === "awaiting_refund";
  const canOpenRefund =
    awaitingRefund &&
    bookings.canViewDetails &&
    refunds.canCreate &&
    canReadBookingPayments(permissions);

  function openContact(item: CancellationCase) {
    setActive(key(item));
    setNote("");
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
    contact: t("contact"),
    retainedVnd: t("money"),
    operatorName: t("operator"),
    bookingStatus: t("bookingStatus"),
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

        return openBooking && bookings.canViewDetails ? (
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
    ...(bookings.canViewDetails
      ? [
          {
            id: "contact",
            header: columnLabels.contact,
            meta: {
              className: "min-w-40 max-w-64 whitespace-normal wrap-anywhere",
            },
            cell: ({ row: { original: item } }) => (
              <div className="grid gap-0.5 text-sm">
                {item.contactPhone && (
                  <a
                    href={"tel:" + item.contactPhone.replace(/[^+\d]/g, "")}
                    className="w-fit hover:text-table-action focus-visible:text-table-action"
                  >
                    {item.contactPhone}
                  </a>
                )}
                <div className="flex flex-wrap items-baseline gap-x-2">
                  {item.contactEmail ? (
                    <a
                      href={
                        "mailto:" +
                        encodeURIComponent(item.contactEmail).replace(
                          /%40/g,
                          "@",
                        )
                      }
                      className="hover:text-table-action focus-visible:text-table-action"
                    >
                      {item.contactEmail}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">
                      {t("noEmail")}
                    </span>
                  )}
                  {item.cancellationEmailFailed && (
                    <span className="text-xs text-destructive">
                      {t("emailFailed")}
                    </span>
                  )}
                </div>
              </div>
            ),
          } satisfies ColumnDef<CancellationCase>,
        ]
      : []),
    {
      accessorKey: "status",
      header: columnLabels.status,
      cell: ({ row: { original: item } }) => <CaseStatus item={item} />,
      filterFn: ({ original: { status } }, _, values: string[]) =>
        values.includes(status) ||
        (status !== "resolved" && values.includes("needsAction")),
    },
    {
      id: "alerts",
      header: columnLabels.alerts,
      accessorFn: (item) =>
        [
          item.reconciliationRequired && "review",
          item.overdue && "overdue",
          item.escalation && "escalation",
          item.cancellationEmailFailed && "emailFailed",
        ].filter(Boolean),
      filterFn: (row, column, values: string[]) =>
        values.every((value) => row.getValue<string[]>(column).includes(value)),
      cell: ({ row: { original: item } }) => (
        <>
          {item.dueAt && (
            <time
              dateTime={item.dueAt}
              className={item.overdue ? "text-destructive" : undefined}
              title={item.overdue ? t("overdue") : undefined}
            >
              {formatDateTime(item.dueAt)}
            </time>
          )}
          {item.reconciliationRequired && (
            <p className="text-muted-foreground">{t("review")}</p>
          )}
          {item.escalation && (
            <p className="text-muted-foreground">{t("escalation")}</p>
          )}
        </>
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
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => <span className="sr-only">{t("history")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu
          container={container}
          label={t("viewCase", { code: row.original.bookingCode })}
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
    columnFilters: { state: filters, onChange: setFilters },
    initialColumnVisibility: { bookingStatus: false },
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
            options: [
              { value: "needsAction", label: t("needsAction") },
              ...caseStatus.options.map((value) => ({
                value,
                label: t(value),
              })),
            ],
          },
          {
            columnId: "alerts",
            title: t("alerts"),
            options: [
              "review",
              "overdue",
              "escalation",
              ...(bookings.canViewDetails ? ["emailFailed"] : []),
            ].map((value) => ({
              value,
              label: t(value),
            })),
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
            title={
              <>
                {t("caseTitle", { code: current.bookingCode })}
                <span className="mt-1 block text-sm font-normal text-muted-foreground">
                  {current.name}
                </span>
              </>
            }
            badge={<CaseStatus item={current} />}
          />
          <DashboardSheetBody>
            <DetailList
              items={[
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
                {
                  label: t(awaitingRefund ? "refundDue" : "due"),
                  value: current.dueAt && (
                    <time
                      dateTime={current.dueAt}
                      className={
                        current.overdue ? "text-destructive" : undefined
                      }
                    >
                      {formatDateTime(current.dueAt)}
                    </time>
                  ),
                },
                { label: booking("departure"), value: current.departureCode },
                {
                  label: t("operator"),
                  value: current.operatorName ?? t("none"),
                },
              ]}
            />
            {awaitingRefund && (
              <p className="text-sm text-muted-foreground">
                {t("refundInstructions")}
              </p>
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
                <SheetDraft
                  dirty={Boolean(note || appointmentDate || choice)}
                />
                <label className="grid gap-2">
                  <span>
                    {t("note")}{" "}
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </span>
                  <Textarea
                    name="note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    required
                    maxLength={1000}
                  />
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
                    <label className="grid gap-2">
                      <span>
                        {t("appointmentTime")} (GMT+7){" "}
                        <span aria-hidden="true" className="text-destructive">
                          *
                        </span>
                      </span>
                      <Input type="time" name="time" required />
                    </label>
                  )}
                </div>
                {!awaitingRefund && (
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
            {current.history.length > 0 && (
              <details className="group rounded-lg border">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 font-medium [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="size-4 group-open:rotate-90"
                    aria-hidden
                  />
                  {t("history")}
                </summary>
                <ol className="divide-y border-t px-3">
                  {current.history.toReversed().map((event, index) => (
                    <li className="grid gap-1 py-3 wrap-anywhere" key={index}>
                      <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                        <time dateTime={event.at}>
                          {formatDateTime(event.at)}
                        </time>
                        <span>
                          {event.actorUserId === "system"
                            ? booking("history.system")
                            : accounts.label(event.actorUserId)}
                        </span>
                      </p>
                      <p className="whitespace-pre-wrap">
                        {event.note ?? event.operatorName ?? t("none")}
                      </p>
                      {event.choice && <p>{t(event.choice)}</p>}
                      {event.appointment && (
                        <p>
                          {t("scheduledFollowUp", {
                            date: formatDateTime(event.appointment),
                          })}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </DashboardSheetBody>
          <DashboardSheetFooter
            onClose={closeContact}
            pending={update.isPending}
            start={
              canOpenRefund && canContact ? (
                <Button
                  type="submit"
                  form={formId}
                  variant="outline"
                  disabled={update.isPending}
                >
                  {t("save")}
                </Button>
              ) : undefined
            }
          >
            {!canOpenRefund && canContact && (
              <Button type="submit" form={formId} disabled={update.isPending}>
                {t("save")}
              </Button>
            )}
            {canOpenRefund &&
              (openBooking ? (
                <Button
                  type="button"
                  disabled={update.isPending}
                  onClick={() => {
                    closeContact();
                    openBooking(current.bookingId, "payments");
                  }}
                >
                  {t("openRefundBooking")}
                </Button>
              ) : (
                <Button
                  nativeButton={false}
                  disabled={update.isPending}
                  render={
                    <Link
                      href={{
                        pathname: dashboardPath("bookings"),
                        query: { record: current.bookingId, mode: "payments" },
                      }}
                    />
                  }
                >
                  {t("openRefundBooking")}
                </Button>
              ))}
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
