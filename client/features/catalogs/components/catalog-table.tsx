"use client";

import type { ComponentType } from "react";
import { useTranslations } from "next-intl";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import type { CatalogTab } from "@/features/dashboard/permissions.generated";
import { HttpError } from "@/lib/http";
import type {
  CatalogItem,
  useCatalogBulkMutation,
} from "../catalog-bulk.queries";
import type { CatalogRowAction } from "../use-catalog-sheet";
import { CatalogBulkActions } from "./catalog-bulk-actions";

export function CatalogTable<T extends CatalogItem>({
  catalog,
  query,
  rows,
  labels,
  fields,
  access,
  bulk,
  getDuplicateAges,
  getName,
  getSearchText,
  Status,
  act,
  onUsage,
  canDelete = () => access.canDelete,
}: {
  catalog: CatalogTab;
  query: UseQueryResult<T[]>;
  rows: T[];
  labels: Record<string, string>;
  fields: ColumnDef<T>[];
  access: { canEdit: boolean; canDelete: boolean };
  bulk: ReturnType<typeof useCatalogBulkMutation>;
  getDuplicateAges?: (ids: string[]) => Map<string, string>;
  getName: (item: T) => string;
  getSearchText: (item: T) => string;
  Status: ComponentType<{ active: boolean }>;
  act: (action: CatalogRowAction, item: T) => void;
  onUsage: (id: string) => void;
  canDelete?: (item: T) => boolean;
}) {
  const label = useTranslations(
    catalog === "destinations" ? "catalogs" : catalog,
  );
  const t = useTranslations(
    catalog === "agePolicies" ? "agePolicies" : "catalogs",
  );
  const catalogs = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const { container } = useDashboardLayout();
  const columns: ColumnDef<T>[] = [
    createSelectionColumn<T>(
      common("selectAll"),
      (item) => common("selectRow") + " · " + getName(item),
    ),
    ...fields,
    {
      accessorKey: "usageCount",
      header: labels.usageCount,
      meta: { className: "text-center" },
      cell: ({ row }) => (
        <button
          type="button"
          className="min-h-9 min-w-9 font-medium tabular-nums hover:text-table-action focus-visible:text-table-action"
          aria-label={catalogs("usageLabel", {
            name: getName(row.original),
            count: row.original.usageCount,
          })}
          onClick={() => onUsage(row.original.id)}
        >
          {row.original.usageCount}
        </button>
      ),
    },
    {
      id: "status",
      accessorFn: (item) => (item.active ? "active" : "inactive"),
      header: labels.status,
      filterFn: (row, id, values: string[]) =>
        values.includes(row.getValue(id)),
      cell: ({ row }) => <Status active={row.original.active} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<CatalogRowAction>
          container={container}
          label={t("actions", { name: getName(row.original) })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(access.canEdit
              ? [{ id: "edit" as const, label: t("edit") }]
              : []),
            ...(canDelete(row.original)
              ? [
                  {
                    id: "delete" as const,
                    label: label("delete"),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          onAction={(action) => act(action, row.original)}
        />
      ),
    },
  ];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (item) => item.id,
    globalFilterFn: (row, _id, value) =>
      normalizeSearch(getSearchText(row.original)).includes(
        normalizeSearch(String(value)),
      ),
  });

  return query.isError && !query.data ? (
    <PageError
      status={query.error instanceof HttpError ? query.error.status : undefined}
      description={label("loadFailed")}
      onRetry={() => query.refetch()}
      retrying={query.isFetching}
    />
  ) : (
    <>
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id]}
        searchPlaceholder={label("search")}
        filters={[
          {
            columnId: "status",
            title: labels.status,
            options: [
              { value: "active", label: t("active") },
              { value: "inactive", label: t("inactive") },
            ],
          },
        ]}
      />
      <DataTableGrid
        table={table}
        empty={
          query.isLoading ? (
            <p role="status">{label("loading")}</p>
          ) : rows.length ? (
            dashboard("noResults")
          ) : (
            label("empty")
          )
        }
      />
      <DataTablePagination table={table} container={container} />
      <CatalogBulkActions
        table={table}
        labels={labels}
        catalog={catalog}
        getDuplicateAges={getDuplicateAges}
        access={access}
        bulk={bulk}
      />
    </>
  );
}
