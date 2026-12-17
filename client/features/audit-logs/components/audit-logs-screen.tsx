"use client";

import { useState } from "react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { useLocale, useTranslations } from "next-intl";

import { DataTableDateRangeFilter } from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { Checkbox } from "@/components/ui/checkbox";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { HttpError } from "@/lib/http";

import { useGetAuditLogs } from "../audit-logs.queries";
import {
  AuditActionSchema,
  AuditDateRangeSchema,
  AuditListSortSchema,
  AuditModuleSchema,
  AuditActorTypeSchema,
  type AuditDateRange,
  type AuditEvent,
} from "../audit-logs.schema";
import { AuditLogDetail } from "./audit-log-detail";
import { useAuditLogsColumns } from "./audit-logs-columns";

const noEvents: AuditEvent[] = [];

export function AuditLogsScreen({
  readerId,
  readerRoleId,
  canRead,
}: {
  readerId: string;
  readerRoleId: string;
  canRead: boolean;
}) {
  const t = useTranslations("auditLogs");
  const dashboard = useTranslations("dashboard");

  return (
    <>
      <PageHeading
        title={dashboard("nav.audit-logs")}
        description={dashboard("descriptions.audit-logs")}
      />
      {canRead ? (
        <AuditLogsTable readerId={readerId} readerRoleId={readerRoleId} />
      ) : (
        <PageError status={403} description={t("noAccess")} />
      )}
    </>
  );
}

function AuditLogsTable({
  readerId,
  readerRoleId,
}: {
  readerId: string;
  readerRoleId: string;
}) {
  const t = useTranslations("auditLogs");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "time", desc: true },
  ]);
  const [selected, setSelected] = useState<AuditEvent>();
  const [columnSort] = sorting;
  const sort = columnSort
    ? AuditListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
        locale,
      })
    : undefined;
  const dateRange = columnFilters.find(({ id }) => id === "time")?.value as
    AuditDateRange | undefined;

  function selectedValues(key: string) {
    return (
      (
        columnFilters.find(({ id }) => id === key)?.value as
          string[] | undefined
      )?.toSorted() ?? []
    );
  }

  const excludeDrafts = columnFilters.some(({ id }) => id === "target");
  const range = dateRange ? AuditDateRangeSchema.parse(dateRange) : undefined;
  const isSearching = search.trim() !== debouncedSearch;
  const query = useGetAuditLogs(
    readerId,
    readerRoleId,
    {
      from: range?.from,
      to: range?.to,
      search: debouncedSearch,
      actions: selectedValues("action"),
      modules: selectedValues("module"),
      actorTypes: selectedValues("actorType"),
      excludeDrafts,
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      sort,
    },
    !isSearching,
  );
  const pending = isSearching || query.isPending || query.isPlaceholderData;
  const catalog = query.data?.catalog;
  const columns = useAuditLogsColumns(container, setSelected, catalog);
  const table = useDataTable({
    columns,
    data: pending ? noEvents : (query.data?.events ?? noEvents),
    getRowId: (event) => event.eventId,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowCount: query.data?.total,
    columnFilters: { state: columnFilters, onChange: setColumnFilters },
    globalFilter: { state: search, onChange: setSearch },
    pagination: { state: pagination, onChange: setPagination },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
  });

  if (query.isError && !isSearching) {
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

  const counts = new Map(
    pending
      ? []
      : query.data?.actionCounts.map(({ action, count }) => [action, count]),
  );
  const empty = pending ? (
    <p role="status">{t("loading")}</p>
  ) : columnFilters.length || debouncedSearch ? (
    dashboard("noResults")
  ) : (
    t("empty")
  );

  return (
    <div className="flex flex-1 flex-col gap-4">
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => t("fields." + id)}
        searchPlaceholder={t("search")}
        searchMaxLength={100}
        filters={[
          {
            columnId: "action",
            title: t("fields.action"),
            counts,
            options: [
              ...AuditActionSchema.options.map((value) => ({
                value,
                label: t("actions." + value),
              })),
              ...(catalog ?? []).map((entry) => ({
                value: entry.action,
                label: locale === "vi" ? entry.vi : entry.en,
              })),
            ],
          },
          {
            columnId: "module",
            title: t("fields.module"),
            options: AuditModuleSchema.options.map((value) => ({
              value,
              label: t("modules." + value),
            })),
          },
          {
            columnId: "actorType",
            title: t("fields.actorType"),
            options: AuditActorTypeSchema.options.map((value) => ({
              value,
              label: t("actorTypes." + value),
            })),
          },
        ]}
      >
        <DataTableDateRangeFilter
          title={t("fields.time")}
          value={dateRange}
          container={container}
          onChange={(value) => table.getColumn("time")?.setFilterValue(value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={excludeDrafts}
            onCheckedChange={(checked) =>
              table
                .getColumn("target")
                ?.setFilterValue(checked ? true : undefined)
            }
          />
          {t("excludeDrafts")}
        </label>
      </DataTableToolbar>
      <DataTableGrid table={table} empty={empty} />
      <DataTablePagination
        table={table}
        container={container}
        disabled={pending}
      />
      {selected && (
        <AuditLogDetail
          event={selected}
          entry={catalog?.find((item) => item.action === selected.action)}
          onClose={() => setSelected(undefined)}
        />
      )}
    </div>
  );
}
