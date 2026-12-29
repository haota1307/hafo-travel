"use client";

import { useState } from "react";
import { Download, ListChecks } from "lucide-react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { downloadCsv } from "@/lib/download-csv";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { PassengerProgress } from "./passenger-status";
import { TaskOverview } from "./task-overview";
import {
  useTaskSummaries,
  useDepartureOperations,
} from "../departure-operations.queries";
import {
  DepartureOperationSchema,
  DepartureOperationStatusSchema,
  type DepartureOperation,
  type DepartureOperationLinkFilters,
} from "../departure-operations.schema";
import {
  departureOperationSections,
  type DepartureOperationMode,
} from "../departure-operations.paths";
import { DepartureMeetingTime } from "./departure-meeting-details";
import { DepartureOperationSheet } from "./departure-operation-sheet";
import { DepartureOperationStatusBadge } from "./departure-operation-status-badge";

const emptyRows: DepartureOperation[] = [];
const notDeparted = "notDeparted";

function getInitialColumnFilters({
  dateFrom,
  dateTo,
  excludeDeparted,
  hasConfirmedBookings,
  missingPassengers,
  missingMeeting,
}: DepartureOperationLinkFilters): ColumnFiltersState {
  const attention = [
    ...(missingMeeting ? ["missingMeeting"] : []),
    ...(missingPassengers ? ["missingPassengers"] : []),
  ];

  return [
    ...(dateFrom || dateTo
      ? [
          {
            id: "departureDate",
            value: { from: dateFrom ?? "", to: dateTo ?? "" },
          },
        ]
      : []),
    ...(excludeDeparted
      ? [{ id: "operationStatus", value: [notDeparted] }]
      : []),
    ...(hasConfirmedBookings
      ? [{ id: "confirmedSeats", value: ["confirmed"] }]
      : []),
    ...(attention.length ? [{ id: "attention", value: attention }] : []),
  ];
}

export function DepartureOperationsScreen({
  reader,
  permissions,
  initialFilters,
}: {
  reader: DepartureReader;
  permissions: string[];
  initialFilters?: DepartureOperationLinkFilters;
}) {
  const t = useTranslations("dashboard");
  const access = usePagePermissions("departure-operations", permissions);
  const canViewTasks = access.canView && access.canViewDetails;
  const summaries = useTaskSummaries(reader, canViewTasks);
  const [tasksOpen, setTasksOpen] = useState(false);
  const taskTitle = t("departureOperations.tasks.overview");
  const params = useSearchParams();
  const record = DepartureOperationSchema.shape.id.safeParse(
    params?.get("record"),
  ).data;

  const requestedMode = params?.get("mode");
  const showNotificationHistory = requestedMode === "notifications";
  const mode =
    requestedMode === "attendance" || showNotificationHistory
      ? "passengers"
      : requestedMode === "edit"
        ? requestedMode
        : (departureOperationSections.find(({ id }) => id === requestedMode)
            ?.id ?? "view");

  function openRecord(id?: string, mode: DepartureOperationMode = "view") {
    const url = new URL(window.location.href);
    url.searchParams.delete("task");
    url.searchParams.delete("booking");

    if (id) {
      url.searchParams.set("record", id);
    } else {
      url.searchParams.delete("record");
    }

    if (id && mode !== "view") {
      url.searchParams.set("mode", mode);
    } else {
      url.searchParams.delete("mode");
    }

    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <PageHeading
        title={t("nav.departure-operations")}
        description={t("descriptions.departure-operations")}
        action={
          canViewTasks && (
            <Button aria-haspopup="dialog" onClick={() => setTasksOpen(true)}>
              <ListChecks />
              {taskTitle}
              {summaries.data &&
                ` (${summaries.data.items.filter((item) => item.status !== "completed").length})`}
            </Button>
          )
        }
      />
      {access.canView ? (
        <DepartureOperationList
          reader={reader}
          taskSummaries={summaries.data}
          canEdit={access.can("departure_operation.update")}
          onView={access.canViewDetails ? openRecord : undefined}
          initialFilters={initialFilters}
        />
      ) : (
        <PageError status={403} />
      )}
      {canViewTasks && tasksOpen && (
        <DashboardSheet onClose={() => setTasksOpen(false)}>
          <DashboardSheetHeader
            description={t("nav.departure-operations")}
            title={taskTitle}
          />
          <DashboardSheetBody>
            {summaries.isError && (
              <div className="flex items-center justify-between gap-3">
                <p role="alert">{t("departureOperations.tasks.error")}</p>
                <Button
                  variant="outline"
                  disabled={summaries.isFetching}
                  onClick={() => void summaries.refetch()}
                >
                  {t("departureOperations.retryOperators")}
                </Button>
              </div>
            )}
            {summaries.isPending && (
              <p role="status">{t("departureOperations.tasks.loading")}</p>
            )}
            {summaries.data && (
              <TaskOverview
                items={summaries.data.items}
                canViewAll={summaries.data.canViewAll}
                onView={(id) => openRecord(id, "tasks")}
              />
            )}
          </DashboardSheetBody>
          <DashboardSheetFooter onClose={() => setTasksOpen(false)} />
        </DashboardSheet>
      )}
      {access.canView && record && (
        <DepartureOperationSheet
          mode={mode}
          key={record + (params?.get("booking") ?? "")}
          id={record}
          reader={reader}
          permissions={permissions}
          showNotificationHistory={showNotificationHistory}
          onClose={() => openRecord()}
          onModeChange={(nextMode) => openRecord(record, nextMode)}
        />
      )}
    </>
  );
}

function DepartureOperationList({
  reader,
  taskSummaries,
  onView,
  canEdit,
  initialFilters = {},
}: {
  reader: DepartureReader;
  canEdit: boolean;
  taskSummaries?: ReturnType<typeof useTaskSummaries>["data"];
  onView?: (id: string, mode?: DepartureOperationMode) => void;
  initialFilters?: DepartureOperationLinkFilters;
}) {
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const t = useTranslations("dashboard.departureOperations");
  const formatter = useFormatter();
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [filters, setFilters] = useState(() =>
    getInitialColumnFilters(initialFilters),
  );
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnSort] = sorting;
  const dateRange = filters.find(({ id }) => id === "departureDate")?.value as
    DateRangeFilterValue | undefined;
  const [status] =
    (filters.find(({ id }) => id === "operationStatus")?.value as
      string[] | undefined) ?? [];
  const includePast =
    status === "completed" ||
    status === "departed" ||
    status === "cancelled" ||
    undefined;
  const mine = (
    filters.find(({ id }) => id === "mine")?.value as string[] | undefined
  )?.includes("mine");
  const attention = filters.find(({ id }) => id === "attention")?.value as
    string[] | undefined;
  const hasConfirmedBookings = (
    filters.find(({ id }) => id === "confirmedSeats")?.value as
      string[] | undefined
  )?.includes("confirmed");
  const searching = search.trim() !== debouncedSearch;
  const query = useDepartureOperations(
    reader,
    {
      locale,
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      dateFrom: dateRange?.from,
      dateTo: dateRange?.to,
      sortOrder: columnSort && (columnSort.desc ? "desc" : "asc"),
      operationStatus: DepartureOperationStatusSchema.safeParse(status).data,
      includePast,
      mine,
      missingPassengers: attention?.includes("missingPassengers") || undefined,
      missingMeeting: attention?.includes("missingMeeting") || undefined,
      excludeDeparted: status === notDeparted,
      hasConfirmedBookings,
    },
    !searching,
  );
  const loading = searching || query.isPending;
  const rows = loading ? emptyRows : (query.data?.items ?? emptyRows);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (row) => row.id,
    JSON.stringify([
      reader.actorId,
      reader.roleId,
      locale,
      search.trim(),
      filters,
    ]),
  );
  const columnLabels: Record<string, string> = {
    tourTitle: t("trip"),
    departureDate: t("columns.date"),
    confirmedSeats: t("columns.confirmedSeats"),
    operationStatus: t("columns.status"),
    operatorName: t("columns.operator"),
    missingPassengers: t("columns.passengerInformation"),
    presentPassengers: t("attendance.tab"),
    meeting: t("columns.meeting"),
  };
  const columnHints: Record<string, string> = {
    departureDate: t("date"),
    confirmedSeats: t("confirmedSeats"),
    operationStatus: t("status"),
    operatorName: t("operator"),
    missingPassengers: t("columns.passengerHint"),
    presentPassengers: t("columns.attendanceHint"),
    meeting: t("meetingTime"),
  };

  const header: ColumnDef<DepartureOperation>["header"] = ({ column }) => (
    <LabeledTooltip label={columnHints[column.id]} portalContainer={container}>
      {column.getCanSort() ? (
        <div>
          <DataTableColumnHeader
            column={column}
            container={container}
            title={columnLabels[column.id]}
          />
        </div>
      ) : (
        <span tabIndex={0}>{columnLabels[column.id]}</span>
      )}
    </LabeledTooltip>
  );

  const columns: ColumnDef<DepartureOperation>[] = [
    createSelectionColumn<DepartureOperation>(
      common("selectAll"),
      (row) => common("selectRow") + " · " + row.code,
    ),
    {
      accessorKey: "tourTitle",
      header: columnLabels.tourTitle,
      enableHiding: false,
      meta: { className: "w-1/4 min-w-44 max-w-0" },
      cell: ({ row: { original } }) => {
        const label = (
          <>
            <span className="shrink-0 font-medium">{original.code}</span>
            <LabeledTooltip
              label={original.tourTitle}
              portalContainer={container}
            >
              <span className="truncate text-muted-foreground">
                {original.tourTitle}
              </span>
            </LabeledTooltip>
          </>
        );

        return onView ? (
          <button
            type="button"
            className="inline-flex max-w-full items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
            onClick={() => onView(original.id)}
          >
            {label}
          </button>
        ) : (
          <span className="inline-flex max-w-full items-baseline gap-2">
            {label}
          </span>
        );
      },
    },
    {
      accessorKey: "confirmedSeats",
      header,
      meta: { className: "text-center tabular-nums" },
      cell: ({ row: { original } }) =>
        `${formatter.number(original.confirmedSeats)}/${formatter.number(original.capacity)}`,
    },
    {
      accessorKey: "presentPassengers",
      header,
      meta: { className: "text-center tabular-nums" },
      cell: ({ row }) => (
        <PassengerProgress
          complete={row.original.presentPassengers}
          total={row.original.confirmedSeats}
        />
      ),
    },
    {
      accessorKey: "missingPassengers",
      header,
      meta: { className: "text-center tabular-nums" },
      cell: ({ row }) => (
        <PassengerProgress
          complete={row.original.completePassengers}
          total={row.original.confirmedSeats}
        />
      ),
    },
    {
      accessorKey: "operatorName",
      header,
      meta: { className: "whitespace-normal min-w-24 max-w-40 wrap-anywhere" },
    },
    {
      id: "meeting",
      meta: { className: "min-w-34 max-w-44 whitespace-normal" },
      accessorFn: (item) => item.meeting?.time,
      header,
      cell: ({ row: { original } }) =>
        original.meeting && <DepartureMeetingTime meeting={original.meeting} />,
    },
    {
      accessorKey: "departureDate",
      enableSorting: true,
      header,
      cell: ({ row: { original } }) => (
        <time dateTime={original.departureDate}>
          {formatDateOnly(original.departureDate)}
        </time>
      ),
    },
    {
      accessorKey: "operationStatus",
      header,
      cell: ({ row: { original } }) => {
        const progress = taskSummaries?.progress[original.id];

        return (
          <div className="space-y-1">
            <DepartureOperationStatusBadge status={original.operationStatus} />
            {onView &&
              original.operationStatus === "completed" &&
              (progress || taskSummaries?.canViewAll) && (
                <button
                  type="button"
                  className={
                    progress?.overdue
                      ? "block text-destructive"
                      : "block text-muted-foreground"
                  }
                  onClick={() => onView(original.id, "tasks")}
                >
                  {progress
                    ? t(
                        taskSummaries?.canViewAll
                          ? "tasks.progress"
                          : "tasks.myProgress",
                        progress,
                      )
                    : t("tasks.resolved")}
                </button>
              )}
            {original.returnOverdue && (
              <p className="text-destructive">{t("completion.overdue")}</p>
            )}
          </div>
        );
      },
    },
    { id: "attention", accessorFn: () => null, enableHiding: false },
    { id: "mine", accessorFn: () => null, enableHiding: false },
  ];

  if (onView) {
    columns.push({
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row: { original } }) => (
        <DataTableRowActionsMenu<DepartureOperationMode>
          container={container}
          label={t("actionsFor", { code: original.code })}
          actions={[
            { id: "view", label: dashboard("detail") },
            ...(canEdit ? [{ id: "edit" as const, label: t("edit") }] : []),
            ...departureOperationSections
              .filter(
                ({ id }) =>
                  id !== "cases" || original.operationStatus === "cancelled",
              )
              .map(({ id, label }) => ({
                id,
                label: t(label),
                separatorBefore:
                  id === "passengers" ||
                  id ===
                    (original.operationStatus === "cancelled"
                      ? "cases"
                      : "tasks"),
              })),
          ]}
          onAction={(action) => onView(original.id, action)}
        />
      ),
    });
  }

  const table = useDataTable({
    columns,
    data: rows,
    rowSelection,
    rowCount: query.data?.total,
    getRowId: (item) => item.id,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    initialColumnVisibility: { attention: false, mine: false },
    columnFilters: { state: filters, onChange: setFilters },
    globalFilter: { state: search, onChange: setSearch },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    pagination: { state: pagination, onChange: setPagination },
  });

  function exportSelected() {
    const fields = [
      {
        id: "tourTitle",
        value: (row: DepartureOperation) => row.code + " · " + row.tourTitle,
      },
      {
        id: "confirmedSeats",
        value: (row: DepartureOperation) =>
          row.confirmedSeats + "/" + row.capacity,
      },
      {
        id: "presentPassengers",
        value: (row: DepartureOperation) =>
          row.presentPassengers + "/" + row.confirmedSeats,
      },
      {
        id: "missingPassengers",
        value: (row: DepartureOperation) =>
          row.completePassengers + "/" + row.confirmedSeats,
      },
      {
        id: "operatorName",
        value: (row: DepartureOperation) =>
          row.operatorName ?? t("unassignedOperator"),
      },
      {
        id: "meeting",
        value: (row: DepartureOperation) =>
          row.meeting
            ? row.meeting.time + " " + formatDateOnly(row.meeting.date)
            : t("meetingNotSet"),
      },
      {
        id: "departureDate",
        value: (row: DepartureOperation) => formatDateOnly(row.departureDate),
      },
      {
        id: "operationStatus",
        value: (row: DepartureOperation) =>
          t(`statuses.${row.operationStatus}`),
      },
    ].filter(({ id }) => table.getColumn(id)?.getIsVisible());

    downloadCsv("departure-operations", [
      ["ID", ...fields.map(({ id }) => columnLabels[id])],
      ...selected.map((row) => [
        row.id,
        ...fields.map(({ value }) => value(row)),
      ]),
    ]);
    table.resetRowSelection();
  }

  if (query.isError) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  return (
    <div className="space-y-3">
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => columnLabels[id] ?? id}
        searchPlaceholder={t("search")}
        searchMaxLength={100}
        filters={[
          {
            columnId: "operationStatus",
            title: columnLabels.operationStatus,
            options: [
              { value: notDeparted, label: t("notDeparted") },
              ...DepartureOperationStatusSchema.options.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              })),
            ],
            maxSelections: 1,
          },
          {
            columnId: "mine",
            title: columnLabels.operatorName,
            options: [{ value: "mine", label: t("myDepartures") }],
            maxSelections: 1,
          },
          {
            columnId: "attention",
            title: t("attention"),
            options: [
              { value: "missingMeeting", label: t("meetingNotSet") },
              { value: "missingPassengers", label: t("hasMissingPassengers") },
            ],
          },
          ...(hasConfirmedBookings
            ? [
                {
                  columnId: "confirmedSeats",
                  title: columnLabels.confirmedSeats,
                  options: [
                    { value: "confirmed", label: t("hasConfirmedBookings") },
                  ],
                  maxSelections: 1,
                },
              ]
            : []),
        ]}
      >
        <DataTableDateRangeFilter
          container={container}
          title={columnLabels.departureDate}
          value={dateRange}
          onChange={(value) =>
            table.getColumn("departureDate")?.setFilterValue(value)
          }
        />
      </DataTableToolbar>
      <DataTableGrid
        table={table}
        empty={loading ? <p role="status">{t("loading")}</p> : t("empty")}
      />
      <DataTablePagination
        table={table}
        container={container}
        disabled={loading}
      />
      <DataTableBulkActions
        container={container}
        count={selected.length}
        entity={dashboard("bulkEntity", {
          section: "departures",
          count: selected.length,
        })}
        onClear={() => table.resetRowSelection()}
      >
        <LabeledTooltip
          label={dashboard("exportSelected")}
          portalContainer={container}
        >
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label={dashboard("exportSelected")}
            onClick={exportSelected}
          >
            <Download />
          </Button>
        </LabeledTooltip>
      </DataTableBulkActions>
    </div>
  );
}
