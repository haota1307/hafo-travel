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
import type { CatalogReader } from "../destinations.queries";
import { departureOperationPath } from "@/features/departure-operations/departure-operations.paths";
import { CatalogBulkActions } from "./catalog-bulk-actions";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import {
  useMeetingPointUsage,
  useMeetingPoints,
} from "../meeting-points.queries";
import type { ManagedMeetingPoint as MeetingPoint } from "../meeting-points.schema";
import { MeetingPointSheet, MeetingPointStatus } from "./meeting-point-sheet";

const emptyRows: MeetingPoint[] = [];

type Action = "view" | "edit" | "delete";

export function MeetingPointsScreen({
  reader,
  permissions,
}: {
  reader: CatalogReader;
  permissions: string[];
}) {
  const t = useTranslations("catalogs");
  const label = useTranslations("meetingPoints");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "meetingPoints");
  const { query, save, remove, bulk } = useMeetingPoints(
    reader,
    access.canView,
  );
  const rows = query.data ?? emptyRows;
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const departures = usePagePermissions("departure-operations", permissions);
  const canViewDetails = departures.canView && departures.canViewDetails;
  const [usageId, setUsageId] = useState("");
  const usage = useMeetingPointUsage(reader, usageId, locale, canViewDetails);
  const used = rows.find((item) => item.id === usageId);
  const [deleting, setDeleting] = useState<MeetingPoint>();
  const selected = rows.find((item) => item.id === sheet?.id);
  const primary = locale === "vi" ? "nameVi" : "nameEn";
  const secondary = locale === "vi" ? "nameEn" : "nameVi";
  const labels: Record<string, string> = {
    nameVi: t("nameVi"),
    nameEn: t("nameEn"),
    address: label("address"),
    usageCount: t("usage"),
    status: dashboard("status"),
  };

  function act(action: Action, item: MeetingPoint) {
    if (action === "delete") {
      setDeleting(item);

      return;
    }

    setSheet({ id: item.id, editing: action === "edit" });
  }

  const columns: ColumnDef<MeetingPoint>[] = [
    createSelectionColumn<MeetingPoint>(
      common("selectAll"),
      (item) => common("selectRow") + " · " + (item[primary] || item.nameVi),
    ),
    ...([primary, secondary] as const).map<ColumnDef<MeetingPoint>>(
      (field) => ({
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
        cell: ({ row }) =>
          row.original[field] ? (
            <button
              type="button"
              className="max-w-60 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
              onClick={() => act("view", row.original)}
            >
              {row.original[field]}
            </button>
          ) : null,
      }),
    ),
    {
      accessorKey: "address",
      header: labels.address,
      cell: ({ row }) => (
        <div className="max-w-64 whitespace-normal wrap-anywhere">
          {row.original.address}
        </div>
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
            name: row.original[primary] || row.original.nameVi,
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
      cell: ({ row }) => <MeetingPointStatus active={row.original.active} />,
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
          label={t("actions", {
            name: row.original[primary] || row.original.nameVi,
          })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(access.canEdit
              ? [{ id: "edit" as const, label: t("edit") }]
              : []),
            ...(access.canDelete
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
      normalizeSearch(
        [row.original.nameVi, row.original.nameEn, row.original.address].join(
          " ",
        ),
      ).includes(normalizeSearch(String(value))),
  });

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="meetingPoints"
        addLabel={label("add")}
        onCreate={
          access.canCreate ? () => setSheet({ editing: true }) : undefined
        }
      />
      {query.isError && !query.data ? (
        <PageError
          status={
            query.error instanceof HttpError ? query.error.status : undefined
          }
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
            catalog="meetingPoints"
            access={access}
            bulk={bulk}
          />
        </>
      )}
      {used && (
        <CatalogUsageSheet
          name={used[primary] || used.nameVi}
          query={usage}
          href={
            canViewDetails
              ? (item) => departureOperationPath(item.id)
              : undefined
          }
          onClose={() => setUsageId("")}
        />
      )}
      {sheet && (sheet.id ? selected : access.canCreate) && (
        <MeetingPointSheet
          key={String(sheet.editing)}
          point={selected}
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
          onSave={async (values) => {
            await save.mutateAsync({ id: sheet.id, values });

            setSheet(undefined);
            toast.add({ type: "success", title: label("saved") });
          }}
        />
      )}
      {deleting && access.canDelete && (
        <ConfirmDialog
          portalContainer={container}
          title={label("delete")}
          description={label("deleteDescription", {
            name: deleting[primary] || deleting.nameVi,
          })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={label("delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                setDeleting(undefined);
                setSheet(undefined);
                toast.add({ type: "success", title: label("deleted") });
              },
              onError: (error) => {
                setDeleting(undefined);
                toast.add({
                  type: "error",
                  title:
                    getApiErrorCode(error) === "MEETING_POINT_IN_USE"
                      ? label("inUse")
                      : t("failed"),
                });
              },
            })
          }
        />
      )}
    </div>
  );
}
