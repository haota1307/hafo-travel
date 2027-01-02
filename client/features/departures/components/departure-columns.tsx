"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { DepartureOperationStatusBadge } from "@/features/departure-operations/components/departure-operation-status-badge";
import { PassengerProgress } from "@/features/departure-operations/components/passenger-status";
import { departureOperationPath } from "@/features/departure-operations/departure-operations.paths";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { Link } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import {
  type Departure,
  type UpdateDepartureStatus,
} from "../departures.schema";
import { DepartureStatusBadge } from "./departure-sheet";
import { canChangeSalesStatus } from "../departure-status";

type DepartureRowAction =
  "view" | "edit" | "delete" | "operate" | Departure["status"];

export function useDepartureColumns({
  canEdit,
  canDelete,
  canOperate,
  openRecord,
  requestDelete,
  requestStatusChange,
}: {
  canEdit: boolean;
  canDelete: boolean;
  canOperate: boolean;
  openRecord: (id: string, mode?: "view" | "edit") => void;
  requestDelete: (rows: Departure[]) => void;
  requestStatusChange: (change: UpdateDepartureStatus) => void;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const format = useFormatter();
  const { container } = useDashboardLayout();

  return useMemo(() => {
    const columnLabels: Record<string, string> = {
      tourTitle: t("primary.departures"),
      departureDate: t("departure.date"),
      capacity: t("departure.remainingSeats"),
      priceVnd: t("departure.price"),
      childPriceVnd: t("departure.childPrice"),
      infantPriceVnd: t("departure.infantPrice"),
      status: t("departure.salesStatus"),
      operationStatus: t("departureOperations.status"),
    };
    const header: ColumnDef<Departure>["header"] = ({ column }) => {
      const title = t(`departure.columns.${column.id}`);

      return (
        <LabeledTooltip
          label={columnLabels[column.id]}
          portalContainer={container}
        >
          {column.getCanSort() ? (
            <div>
              <DataTableColumnHeader
                className="max-2xl:[&_button]:gap-1 max-2xl:[&_button]:pe-0 max-2xl:[&_svg]:ms-0"
                container={container}
                column={column}
                title={title}
              />
            </div>
          ) : (
            <span tabIndex={0}>{title}</span>
          )}
        </LabeledTooltip>
      );
    };
    const columns: ColumnDef<Departure>[] = [
      createSelectionColumn<Departure>(
        common("selectAll"),
        (row) => common("selectRow") + " · " + row.code,
      ),
      {
        accessorKey: "tourTitle",
        header: columnLabels.tourTitle,
        enableHiding: false,
        meta: { className: "w-1/4 min-w-44 max-w-0" },
        cell: ({ row: { original } }) => (
          <button
            type="button"
            className="inline-flex max-w-full items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
            onClick={() => openRecord(original.id)}
          >
            <span className="shrink-0 font-medium">{original.code}</span>
            <LabeledTooltip
              label={original.tourTitle}
              portalContainer={container}
            >
              <span className="truncate text-muted-foreground">
                {original.tourTitle}
              </span>
            </LabeledTooltip>
          </button>
        ),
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
        accessorKey: "capacity",
        enableSorting: true,
        header,
        cell: ({ row: { original } }) => {
          const label = t("departure.seatBreakdown", {
            capacity: original.capacity,
            held: original.heldSeats,
            confirmed: original.confirmedSeats,
            remaining: original.remainingSeats,
          });

          return (
            <LabeledTooltip label={label} portalContainer={container}>
              <span tabIndex={0} aria-label={label}>
                <PassengerProgress
                  complete={original.remainingSeats}
                  total={original.capacity}
                />
              </span>
            </LabeledTooltip>
          );
        },
      },
      {
        accessorKey: "priceVnd",
        enableSorting: true,
        header,
        cell: ({ row }) =>
          format.number(row.original.priceVnd, vndFormatOptions),
      },
      ...(["childPriceVnd", "infantPriceVnd"] as const).map(
        (accessorKey): ColumnDef<Departure> => ({
          accessorKey,
          header,
          enableSorting: false,
          cell: ({ row: { original } }) => {
            const value = original[accessorKey];

            if (value === undefined) {
              return null;
            }
            if (value === 0) {
              return t("departure.priceFree");
            }

            return format.number(value, vndFormatOptions);
          },
        }),
      ),
      {
        accessorKey: "status",
        header,
        cell: ({ row }) => (
          <DepartureStatusBadge status={row.original.status} />
        ),
      },
      {
        accessorKey: "operationStatus",
        header,
        enableSorting: false,
        cell: ({ row: { original } }) =>
          original.operationStatus && (
            <DepartureOperationStatusBadge status={original.operationStatus} />
          ),
      },
      {
        id: "actions",
        enableHiding: false,
        enableSorting: false,
        meta: { className: "w-10 text-end" },
        header: () => <span className="sr-only">{t("detail")}</span>,
        cell: ({ row: { original } }) => {
          const nextStatus = original.status === "open" ? "closed" : "open";

          return (
            <DataTableRowActionsMenu<DepartureRowAction>
              container={container}
              label={t("viewRecord", { name: original.tourTitle })}
              actions={[
                { id: "view", label: t("detail") },
                ...(canEdit
                  ? [{ id: "edit" as const, label: t("departure.edit") }]
                  : []),
                ...(canOperate
                  ? [
                      {
                        id: "operate" as const,
                        label: t("departureOperations.open"),
                        render: (
                          <Link href={departureOperationPath(original.id)} />
                        ),
                      },
                    ]
                  : []),
                ...(canEdit && canChangeSalesStatus(original)
                  ? [
                      {
                        id: nextStatus,
                        label: t(`departure.actions.${nextStatus}`),
                      } as const,
                    ]
                  : []),
                ...(canDelete
                  ? [
                      {
                        id: "delete" as const,
                        label: t("departure.delete"),
                        destructive: true,
                      },
                    ]
                  : []),
              ]}
              onAction={(action) => {
                if (action === "delete") {
                  requestDelete([original]);
                } else if (action === "view" || action === "edit") {
                  openRecord(original.id, action);
                } else if (action === "open" || action === "closed") {
                  requestStatusChange({ ids: [original.id], status: action });
                }
              }}
            />
          );
        },
      },
    ];

    return { columns, columnLabels };
  }, [
    canOperate,
    canDelete,
    canEdit,
    common,
    container,
    format,
    openRecord,
    requestDelete,
    requestStatusChange,
    t,
  ]);
}
