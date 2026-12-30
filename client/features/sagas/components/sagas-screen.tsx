"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  ColumnFiltersState,
  PaginationState,
} from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { CircleCheck, Clock, RefreshCw, TriangleAlert } from "lucide-react";

import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardHeader,
  CardDescription,
  CardTitle,
  CardAction,
} from "@/components/ui/card";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

import { useGetSagas } from "../sagas.queries";
import { SagaSheet } from "./saga-sheet";
import {
  SagaNameSchema,
  SagaStatusSchema,
  type SagaItem,
} from "../sagas.schema";

const noRows: SagaItem[] = [];

const statuses = {
  processing: { tone: "info", icon: RefreshCw },
  waiting: { tone: "warning", icon: Clock },
  intervention: { tone: "error", icon: TriangleAlert },
  completed: { tone: "success", icon: CircleCheck },
} as const;

function showRecord(id?: string) {
  const url = new URL(window.location.href);

  if (id) {
    url.searchParams.set("record", id);
  } else {
    url.searchParams.delete("record");
  }

  window.history.replaceState(null, "", url);
}

export function SagasScreen({
  readerId,
  readerRoleId,
  permissions,
}: {
  readerId: string;
  readerRoleId: string;
  permissions: string[];
}) {
  const t = useTranslations("sagas");
  const dashboard = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const record = useSearchParams().get("record");
  const canViewBooking = usePagePermissions(
    "bookings",
    permissions,
  ).canViewDetails;
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const range = columnFilters.find(({ id }) => id === "updatedAt")?.value as
    DateRangeFilterValue | undefined;

  function selected(key: string) {
    return (
      (
        columnFilters.find(({ id }) => id === key)?.value as
          string[] | undefined
      )?.toSorted() ?? []
    );
  }

  const searching = search.trim() !== debouncedSearch;
  const query = useGetSagas(
    readerId,
    readerRoleId,
    {
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      names: selected("name"),
      statuses: selected("status"),
      ...range,
    },
    !searching,
  );
  const pending = searching || query.isPending || query.isPlaceholderData;
  const columns = useMemo<ColumnDef<SagaItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: t("fields.name"),
        cell: ({ row }) => (
          <div className="grid gap-1">
            <button
              type="button"
              className="text-start font-medium hover:text-table-action focus-visible:text-table-action"
              onClick={() => showRecord(row.original.id)}
            >
              {t("names." + row.original.name)}
            </button>
            <span className="font-mono text-xs text-muted-foreground select-all">
              {row.original.id}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "references",
        header: t("fields.references"),
        cell: ({ row }) =>
          row.original.references.length ? (
            <div className="grid gap-1">
              {row.original.references.map((code) => (
                <span key={code} className="font-mono text-xs">
                  {code}
                </span>
              ))}
            </div>
          ) : (
            "—"
          ),
      },
      {
        accessorKey: "step",
        header: t("fields.step"),
        cell: ({ row }) =>
          row.original.step ? t("steps." + row.original.step) : "—",
      },
      {
        accessorKey: "status",
        header: t("fields.status"),
        cell: ({ row }) => (
          <StatusBadge tone={statuses[row.original.status].tone}>
            {t("statuses." + row.original.status)}
          </StatusBadge>
        ),
      },
      { accessorKey: "attempts", header: t("fields.attempts") },
      {
        accessorKey: "updatedAt",
        header: t("fields.updatedAt"),
        cell: ({ row }) => formatDateTime(row.original.updatedAt),
      },
      {
        id: "actions",
        enableHiding: false,
        enableSorting: false,
        meta: { className: "w-10 text-end" },
        header: () => <span className="sr-only">{dashboard("detail")}</span>,
        cell: ({ row }) => (
          <DataTableRowActionsMenu
            container={container}
            label={dashboard("viewRecord", { name: row.original.id })}
            actions={[{ id: "view", label: dashboard("detail") }]}
            onAction={() => showRecord(row.original.id)}
          />
        ),
      },
    ],
    [t, dashboard, container],
  );
  const table = useDataTable({
    columns,
    data: pending ? noRows : (query.data?.items ?? noRows),
    getRowId: (row) => row.id,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowCount: query.data?.total,
    columnFilters: { state: columnFilters, onChange: setColumnFilters },
    globalFilter: { state: search, onChange: setSearch },
    pagination: { state: pagination, onChange: setPagination },
  });

  if (query.isError && !searching) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  const empty = pending ? (
    <p role="status">{t("loading")}</p>
  ) : columnFilters.length || debouncedSearch ? (
    dashboard("noResults")
  ) : (
    t("empty")
  );

  return (
    <>
      <PageHeading
        title={dashboard("nav.sagas")}
        description={dashboard("descriptions.sagas")}
      />
      <div className="flex flex-1 flex-col gap-4">
        <div className="grid grid-cols-2 gap-4 @3xl/content:grid-cols-4">
          {SagaStatusSchema.options.map((status) => {
            const Icon = statuses[status].icon;

            return (
              <Card key={status}>
                <CardHeader>
                  <CardDescription>{t("statuses." + status)}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">
                    {pending ? "—" : query.data?.statistics[status]}
                  </CardTitle>
                  <CardAction>
                    <Icon
                      className={
                        status === "intervention"
                          ? "size-5 text-destructive"
                          : "size-5 text-muted-foreground"
                      }
                      aria-hidden
                    />
                  </CardAction>
                </CardHeader>
              </Card>
            );
          })}
        </div>
        <DataTableToolbar
          table={table}
          container={container}
          label={(id) => t("fields." + id)}
          searchPlaceholder={t("search")}
          searchMaxLength={100}
          filters={[
            {
              columnId: "name",
              title: t("fields.name"),
              options: SagaNameSchema.options.map((value) => ({
                value,
                label: t("names." + value),
              })),
            },
            {
              columnId: "status",
              title: t("fields.status"),
              options: SagaStatusSchema.options.map((value) => ({
                value,
                label: t("statuses." + value),
              })),
            },
          ]}
        >
          <DataTableDateRangeFilter
            title={t("fields.updatedAt")}
            value={range}
            container={container}
            onChange={(value) =>
              table.getColumn("updatedAt")?.setFilterValue(value)
            }
          />
        </DataTableToolbar>
        <DataTableGrid
          table={table}
          empty={empty}
          onRowClick={(row) => showRecord(row.id)}
        />
        <DataTablePagination
          table={table}
          container={container}
          disabled={pending}
        />
      </div>
      {record && (
        <SagaSheet
          key={record}
          id={record}
          readerId={readerId}
          readerRoleId={readerRoleId}
          permissions={permissions}
          canViewBooking={canViewBooking}
          onOpen={showRecord}
          onClose={() => showRecord()}
        />
      )}
    </>
  );
}
