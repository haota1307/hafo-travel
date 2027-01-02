"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { getApiErrorCode } from "@/lib/api-error";
import {
  useDestinationUsage,
  useDestinations,
  type CatalogReader,
} from "../destinations.queries";
import type { ManagedDestination as Destination } from "../destinations.schema";
import { useCatalogSheet } from "../use-catalog-sheet";
import { CatalogTable } from "./catalog-table";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import { DestinationSheet, DestinationStatus } from "./destination-sheet";

const emptyRows: Destination[] = [];

export function DestinationsScreen({
  reader,
  permissions,
}: {
  reader: CatalogReader;
  permissions: string[];
}) {
  const t = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "destinations");
  const { query, save, remove, bulk } = useDestinations(reader, access.canView);
  const rows = query.data ?? emptyRows;
  const { canView: canViewTours } = usePagePermissions("tours", permissions);
  const [usageId, setUsageId] = useState("");
  const usage = useDestinationUsage(reader, usageId, locale, canViewTours);
  const used = rows.find((item) => item.id === usageId);
  const {
    sheet,
    selected,
    deleting,
    act,
    create,
    setEditing,
    close,
    cancelDelete,
  } = useCatalogSheet(rows);

  const primary = locale === "vi" ? "nameVi" : "nameEn";
  const secondary = locale === "vi" ? "nameEn" : "nameVi";
  const labels: Record<string, string> = {
    nameVi: t("nameVi"),
    nameEn: t("nameEn"),
    description: t("notes"),
    usageCount: t("usage"),
    status: dashboard("status"),
  };

  const fields: ColumnDef<Destination>[] = [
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
  ];

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="destinations"
        addLabel={t("add")}
        onCreate={access.canCreate ? create : undefined}
      />
      <CatalogTable
        catalog="destinations"
        query={query}
        rows={rows}
        labels={labels}
        fields={fields}
        access={access}
        bulk={bulk}
        getName={(item) => item[primary]}
        getSearchText={(item) => item.nameVi + " " + item.nameEn}
        Status={DestinationStatus}
        act={act}
        onUsage={setUsageId}
      />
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
          onClose={close}
          onEdit={access.canEdit ? setEditing : undefined}
          onDelete={
            selected && access.canDelete
              ? () => act("delete", selected)
              : undefined
          }
          onSave={(values) =>
            save.mutate(
              { id: sheet.id, values },
              {
                onSuccess: () => {
                  close();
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
          onCancel={cancelDelete}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                cancelDelete();
                close();
                toast.add({ type: "success", title: t("deleted") });
              },
              onError: (error) => {
                cancelDelete();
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
