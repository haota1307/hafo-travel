"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { getApiErrorCode } from "@/lib/api-error";
import { HttpError } from "@/lib/http";
import {
  useDestinationUsage,
  useDestinations,
  type CatalogReader,
} from "../destinations.queries";
import type { ManagedDestination as Destination } from "../destinations.schema";
import { CatalogBulkActions } from "./catalog-bulk-actions";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import { DestinationSheet, DestinationStatus } from "./destination-sheet";

const emptyRows: Destination[] = [];

type Action = "view" | "edit" | "delete";

export function DestinationsScreen({
  reader,
  permissions,
}: {
  reader: CatalogReader;
  permissions: string[];
}) {
  const t = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "destinations");
  const { query, save, remove, bulk } = useDestinations(reader, access.canView);
  const rows = query.data ?? emptyRows;
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const { canView: canViewTours } = usePagePermissions("tours", permissions);
  const [usageId, setUsageId] = useState("");
  const usage = useDestinationUsage(reader, usageId, locale, canViewTours);
  const used = rows.find((item) => item.id === usageId);
  const [deleting, setDeleting] = useState<Destination>();
  const selected = rows.find((item) => item.id === sheet?.id);
  const primary = locale === "vi" ? "nameVi" : "nameEn";
  const secondary = locale === "vi" ? "nameEn" : "nameVi";
  const labels: Record<string, string> = {
    nameVi: t("nameVi"),
    nameEn: t("nameEn"),
    description: t("notes"),
    usageCount: t("usage"),
    status: dashboard("status"),
  };

  function act(action: Action, item: Destination) {
    if (action === "delete") {
      setDeleting(item);

      return;
    }

    setSheet({ id: item.id, editing: action === "edit" });
  }

  const columns: ColumnDef<Destination>[] = [
    createSelectionColumn<Destination>(
      common("selectAll"),
      (item) => common("selectRow") + " · " + item[primary],
    ),
    ...([primary, secondary] as const).map<ColumnDef<Destination>>((field) => ({
      accessorKey: field,
      enableSorting: true,
      enableHiding: field !== primary,
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={labels[field]}
        />
      ),
      cell: ({ row }) => (
        <button
          type="button"
          className="max-w-64 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
          onClick={() => act("view", row.original)}
        >
          {row.original[field]}
        </button>
      ),
    })),
    {
      accessorKey: "description",
      header: labels.description,
      cell: ({ row }) => (
        <div className="max-w-60 truncate">{row.original.description}</div>
      ),
    },
    {
      accessorKey: "usageCount",
      header: labels.usageCount,
      meta: { className: "text-center" },
      cell: ({ row }) => (
        <button
          type="button"
          className="min-h-9 min-w-9 font-medium tabular-nums hover:text-table-action focus-visible:text-table-action"
          aria-label={t("usageLabel", {
            name: row.original[primary],
            count: row.original.usageCount,
          })}
          onClick={() => setUsageId(row.original.id)}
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
      cell: ({ row }) => <DestinationStatus active={row.original.active} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<Action>
          container={container}
          label={t("actions", { name: row.original[primary] })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(access.canEdit
              ? [{ id: "edit" as const, label: t("edit") }]
              : []),
            ...(access.canDelete
              ? [
                  {
                    id: "delete" as const,
                    label: t("delete"),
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
      normalizeSearch(row.original.nameVi + " " + row.original.nameEn).includes(
        normalizeSearch(String(value)),
      ),
  });

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="destinations"
        addLabel={t("add")}
        onCreate={
          access.canCreate ? () => setSheet({ editing: true }) : undefined
        }
      />
      {query.isError && !query.data ? (
        <PageError
          status={
            query.error instanceof HttpError ? query.error.status : undefined
          }
          description={t("loadFailed")}
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <>
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => labels[id]}
            searchPlaceholder={t("search")}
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
                <p role="status">{t("loading")}</p>
              ) : rows.length ? (
                dashboard("noResults")
              ) : (
                t("empty")
              )
            }
          />
          <DataTablePagination table={table} container={container} />
          <CatalogBulkActions
            table={table}
            labels={labels}
            catalog="destinations"
            access={access}
            bulk={bulk}
          />
        </>
      )}
      {used && (
        <CatalogUsageSheet
          name={used[primary]}
          query={usage}
          href={
            canViewTours
              ? (item) =>
                  `/dashboard/tours/${item.id}?mode=view&language=${item.locale ?? locale}`
              : undefined
          }
          onClose={() => setUsageId("")}
        />
      )}
      {sheet && (sheet.id ? selected : access.canCreate) && (
        <DestinationSheet
          key={String(sheet.editing)}
          destination={selected}
          editing={sheet.editing && (!selected || access.canEdit)}
          pending={save.isPending}
          onClose={() => setSheet(undefined)}
          onEdit={
            access.canEdit
              ? (editing) => setSheet({ ...sheet, editing })
              : undefined
          }
          onDelete={
            access.canDelete && selected
              ? () => setDeleting(selected)
              : undefined
          }
          onSave={(values) =>
            save.mutate(
              { id: sheet.id, values },
              {
                onSuccess: () => {
                  setSheet(undefined);
                  toast.add({ type: "success", title: t("saved") });
                },
                onError: () => toast.add({ type: "error", title: t("failed") }),
              },
            )
          }
        />
      )}
      {deleting && access.canDelete && (
        <ConfirmDialog
          portalContainer={container}
          title={t("delete")}
          description={t("deleteDescription", { name: deleting[primary] })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t("delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                setDeleting(undefined);
                setSheet(undefined);
                toast.add({ type: "success", title: t("deleted") });
              },
              onError: (error) => {
                setDeleting(undefined);
                toast.add({
                  type: "error",
                  title: t(
                    getApiErrorCode(error) === "DESTINATION_IN_USE"
                      ? "inUse"
                      : "failed",
                  ),
                });
              },
            })
          }
        />
      )}
    </div>
  );
}
