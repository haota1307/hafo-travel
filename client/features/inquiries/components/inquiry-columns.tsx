"use client";

import { useMemo } from "react";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";

import { formatDateTime } from "@/lib/format-date-time";
import { DashboardStatusBadge } from "@/features/dashboard/components/dashboard-status-badge";
import type { Inquiry } from "../inquiries.schema";

export function useInquiryColumns({
  container,
  openRecord,
  canEdit,
  canDelete,
  onDelete,
  retreatLabels,
}: {
  container: HTMLElement | null;
  canEdit: boolean;
  canDelete: boolean;
  onDelete: (rows: Inquiry[]) => void;
  openRecord: (id: string, mode?: "view" | "edit") => void;
  retreatLabels: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");

  return useMemo<ColumnDef<Inquiry>[]>(() => {
    const columns: ColumnDef<Inquiry>[] = [
      createSelectionColumn<Inquiry>(
        common("selectAll"),
        (inquiry) => common("selectRow") + " · " + inquiry.name,
      ),
      {
        accessorKey: "name",
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("primary.inquiries")}
          />
        ),
        cell: ({ row }) => (
          <button
            type="button"
            className="text-start font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => openRecord(row.original.id)}
          >
            {row.original.name}
          </button>
        ),
      },
    ];

    const fields = [
      {
        id: "email",
        title: t("fields.email"),
        value: (row: Inquiry) => row.email || "—",
      },
      {
        id: "phoneNumber",
        title: t("fields.phoneNumber"),
        value: (row: Inquiry) => row.phoneNumber || "—",
      },
      {
        id: "retreatSlug",
        title: t("fields.tour"),
        value: (row: Inquiry) =>
          retreatLabels.get(row.retreatSlug ?? "") ?? (row.retreatSlug || "—"),
      },
      {
        id: "ownerName",
        title: t("fields.owner"),
        value: (row: Inquiry) =>
          row.ownerName || (row.ownerUserId ? "—" : t("unassigned")),
      },
      {
        id: "createdAt",
        title: t("fields.date"),
        value: (row: Inquiry) => formatDateTime(row.createdAt),
      },
      {
        id: "status",
        title: t("status"),
        value: (row: Inquiry) => row.status,
      },
    ];

    for (const { id, title, value } of fields) {
      columns.push({
        id,
        accessorFn: value,
        enableSorting: id !== "email" && id !== "phoneNumber",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={title}
          />
        ),
        cell: ({ row }) =>
          id === "status" ? (
            <DashboardStatusBadge status={row.original.status} />
          ) : (
            <span className="block max-w-64 whitespace-normal">
              {value(row.original)}
            </span>
          ),
      });
    }

    columns.push({
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{t("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<"view" | "edit" | "delete">
          container={container}
          label={t("viewRecord", { name: row.original.name })}
          actions={[
            { id: "view", label: t("inquiry.view") },
            ...(canEdit
              ? [{ id: "edit" as const, label: t("inquiry.edit") }]
              : []),
            ...(canDelete
              ? [
                  {
                    id: "delete" as const,
                    label: t("inquiry.delete"),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          onAction={(action) => {
            if (action === "delete") {
              onDelete([row.original]);
            } else {
              openRecord(row.original.id, action);
            }
          }}
        />
      ),
    });

    return columns;
  }, [
    common,
    t,
    container,
    openRecord,
    canEdit,
    canDelete,
    onDelete,
    retreatLabels,
  ]);
}
