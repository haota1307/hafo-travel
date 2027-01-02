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
import type { CatalogReader } from "../destinations.queries";
import { departureOperationPath } from "@/features/departure-operations/departure-operations.paths";
import { useCatalogSheet } from "../use-catalog-sheet";
import { CatalogTable } from "./catalog-table";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import {
  useMeetingPointUsage,
  useMeetingPoints,
} from "../meeting-points.queries";
import type { ManagedMeetingPoint as MeetingPoint } from "../meeting-points.schema";
import { MeetingPointSheet, MeetingPointStatus } from "./meeting-point-sheet";

const emptyRows: MeetingPoint[] = [];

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
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "meetingPoints");
  const { query, save, remove, bulk } = useMeetingPoints(
    reader,
    access.canView,
  );
  const rows = query.data ?? emptyRows;
  const departures = usePagePermissions("departure-operations", permissions);
  const canViewDetails = departures.canView && departures.canViewDetails;
  const [usageId, setUsageId] = useState("");
  const usage = useMeetingPointUsage(reader, usageId, locale, canViewDetails);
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
    address: label("address"),
    usageCount: t("usage"),
    status: dashboard("status"),
  };

  const fields: ColumnDef<MeetingPoint>[] = [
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
  ];

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="meetingPoints"
        addLabel={label("add")}
        onCreate={access.canCreate ? create : undefined}
      />
      <CatalogTable
        catalog="meetingPoints"
        query={query}
        rows={rows}
        labels={labels}
        fields={fields}
        access={access}
        bulk={bulk}
        getName={(item) => item[primary] || item.nameVi}
        getSearchText={(item) =>
          [item.nameVi, item.nameEn, item.address].join(" ")
        }
        Status={MeetingPointStatus}
        act={act}
        onUsage={setUsageId}
      />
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
          onClose={close}
          onEdit={access.canEdit ? setEditing : undefined}
          onDelete={
            selected && access.canDelete
              ? () => act("delete", selected)
              : undefined
          }
          onSave={async (values) => {
            await save.mutateAsync({ id: sheet.id, values });

            close();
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
          onCancel={cancelDelete}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                cancelDelete();
                close();
                toast.add({ type: "success", title: label("deleted") });
              },
              onError: (error) => {
                cancelDelete();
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
