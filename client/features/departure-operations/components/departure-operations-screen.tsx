"use client";

import { useState } from "react";
import { ListChecks } from "lucide-react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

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
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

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
  const mode =
    requestedMode === "edit"
      ? requestedMode
      : (departureOperationSections.find(({ id }) => id === requestedMode)
          ?.id ?? "view");

  function openRecord(id?: string, mode: DepartureOperationMode = "view") {
    const url = new URL(window.location.href);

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
              {summaries.data && ` (${summaries.data.items.length})`}
            </Button>
          )
        }
      />
      {access.canView ? (
        <DepartureOperationList
          reader={reader}
          progress={summaries.data?.progress}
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
          key={record}
          id={record}
          reader={reader}
          permissions={permissions}
          onClose={() => openRecord()}
          onModeChange={(nextMode) => openRecord(record, nextMode)}
        />
      )}
    </>
  );
}

function DepartureOperationList({
  reader,
  progress,
  onView,
  canEdit,
  initialFilters = {},
}: {
  reader: DepartureReader;
  canEdit: boolean;
  progress?: NonNullable<
    ReturnType<typeof useTaskSummaries>["data"]
  >["progress"];
  onView?: (id: string, mode?: DepartureOperationMode) => void;
  initialFilters?: DepartureOperationLinkFilters;
}) {
  const dashboard = useTranslations("dashboard");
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
  const columnLabels: Record<string, string> = {
    tourTitle: t("trip"),
    departureDate: t("date"),
    confirmedSeats: t("confirmedSeats"),
    operationStatus: t("status"),
    operatorName: t("operator"),
    missingPassengers: t("passengerInformation"),
    presentPassengers: t("attendance.tab"),
    meeting: t("meetingTime"),
  };

  const columns: ColumnDef<DepartureOperation>[] = [
    {
      accessorKey: "tourTitle",
      header: columnLabels.tourTitle,
      enableHiding: false,
      cell: ({ row: { original } }) => {
        const label = (
          <>
            <span className="shrink-0 font-medium">{original.code}</span>
            <span className="truncate text-muted-foreground">
              {original.tourTitle}
            </span>
          </>
        );

        return onView ? (
          <button
            type="button"
            className="inline-flex max-w-80 items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
            onClick={() => onView(original.id)}
          >
            {label}
          </button>
        ) : (
          <span className="inline-flex max-w-80 items-baseline gap-2">
            {label}
          </span>
        );
      },
    },
    {
      accessorKey: "departureDate",
      enableSorting: true,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          container={container}
          title={columnLabels.departureDate}
        />
      ),
      cell: ({ row: { original } }) => (
        <time dateTime={original.departureDate}>
          {formatDateOnly(original.departureDate)}
        </time>
      ),
    },
    {
      accessorKey: "confirmedSeats",
      header: columnLabels.confirmedSeats,
      cell: ({ row: { original } }) =>
        `${formatter.number(original.confirmedSeats)}/${formatter.number(original.capacity)}`,
    },
    {
      accessorKey: "presentPassengers",
      header: columnLabels.presentPassengers,
      cell: ({ row: { original } }) =>
        t("attendance.presentCount", {
          count: original.presentPassengers,
          total: original.confirmedSeats,
        }),
    },
    {
      accessorKey: "missingPassengers",
      header: columnLabels.missingPassengers,
      cell: ({ row: { original } }) => (
        <div className="grid gap-0.5">
          <span>
            {t("passengerProgress", {
              complete: original.completePassengers,
              total: original.confirmedSeats,
            })}
          </span>
          {original.missingPassengers > 0 && (
            <span className="text-amber-700 dark:text-amber-300">
              {t("missingPassengerCount", {
                count: original.missingPassengers,
              })}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "operationStatus",
      header: columnLabels.operationStatus,
      cell: ({ row: { original } }) => (
        <div className="space-y-1">
          <DepartureOperationStatusBadge status={original.operationStatus} />
          {onView && progress && original.operationStatus === "completed" && (
            <button
              className={
                progress[original.id]?.overdue
                  ? "block text-destructive"
                  : "block text-muted-foreground"
              }
              onClick={() => onView(original.id, "tasks")}
            >
              {progress[original.id]
                ? t("tasks.progress", progress[original.id])
                : t("tasks.resolved")}
            </button>
          )}
          {original.returnOverdue && (
            <p className="text-destructive">{t("completion.overdue")}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "operatorName",
      header: columnLabels.operatorName,
      cell: ({ row: { original } }) =>
        original.operatorName ?? t("unassignedOperator"),
    },
    {
      id: "meeting",
      accessorFn: (item) => item.meeting?.time,
      header: columnLabels.meeting,
      cell: ({ row: { original } }) =>
        original.meeting ? (
          <time
            dateTime={
              original.meeting.date + "T" + original.meeting.time + ":00+07:00"
            }
          >
            {formatDateOnly(original.meeting.date)} · {original.meeting.time}
          </time>
        ) : (
          <span className="text-muted-foreground">{t("meetingNotSet")}</span>
        ),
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
    data: loading ? emptyRows : (query.data?.items ?? emptyRows),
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
            title: t("status"),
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
            title: t("operator"),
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
                  title: t("confirmedSeats"),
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
          title={t("date")}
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
    </div>
  );
}
