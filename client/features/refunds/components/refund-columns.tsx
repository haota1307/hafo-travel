"use client";
import { useFormatter, useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import type { useAccountNames } from "@/features/users/use-account-names";
import type { Refund } from "../refunds.schema";
import { RefundActions } from "./refund-actions";
import { RefundStatusBadge } from "./refund-details";

export function useRefundColumns({
  reader,
  actorName,
  permissions,
  staff,
  updateLocation,
  updateSelected,
}: {
  reader: BookingReader;
  actorName?: string;
  permissions: string[];
  staff: ReturnType<typeof useAccountNames>;
  updateLocation: (id: string) => void;
  updateSelected: (id: string, refund: Refund) => void;
}) {
  const t = useTranslations("dashboard.refund");
  const common = useTranslations("dashboardCommon");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const labels: Record<string, string> = {
    code: [t("code"), t("booking")].join(" / "),
    customerName: t("customerName"),
    tourTitle: t("tourTitle"),
    amount: t("amount"),
    method: t("method"),
    reason: t("reason"),
    status: t("status"),
    occurredAt: t("occurredAt"),
    createdBy: t("createdBy"),
    bankReference: t("bankReference"),
    createdAt: t("createdAt"),
  };
  const header: ColumnDef<Refund>["header"] = ({ column }) => (
    <DataTableColumnHeader
      className="[&_svg]:ms-0"
      column={column}
      container={container}
      title={labels[column.id]}
    />
  );
  const columns: ColumnDef<Refund>[] = [
    createSelectionColumn<Refund>(
      common("selectAll"),
      ({ code }) => `${common("selectRow")} · ${code}`,
    ),
    {
      accessorKey: "code",
      enableHiding: false,
      header,
      cell: ({ row: { original } }) => (
        <button
          type="button"
          className="inline-flex max-w-80 items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
          onClick={() => updateLocation(original.refundId)}
        >
          <span className="shrink-0 font-medium">{original.code}</span>{" "}
          <span className="truncate text-muted-foreground">
            {original.bookingCode}
          </span>
        </button>
      ),
    },

    {
      accessorKey: "customerName",
      header,
      meta: { className: "min-w-32 whitespace-normal wrap-anywhere" },
      enableSorting: false,
    },
    {
      accessorKey: "tourTitle",
      header,
      enableSorting: false,
    },
    {
      accessorKey: "amount",
      enableSorting: true,
      header,
      meta: { className: "tabular-nums" },
      cell: ({ row }) => format.number(row.original.amount, vndFormatOptions),
    },
    {
      accessorKey: "method",
      header,
      cell: ({ row }) => t(row.original.method),
    },
    {
      accessorKey: "reason",
      header,
      cell: ({ row }) => t(row.original.reason),
    },
    {
      id: "status",
      accessorFn: (refund) => (refund.voidedAt ? "voided" : "active"),
      header,
      cell: ({ row }) => <RefundStatusBadge refund={row.original} />,
    },
    {
      accessorKey: "occurredAt",
      enableSorting: true,
      header,
      cell: ({ row }) => formatDateTime(row.original.occurredAt),
    },
    {
      accessorKey: "createdBy",
      header,
      meta: { className: "min-w-36 whitespace-normal wrap-anywhere" },
      cell: ({ row }) => staff.render(row.original.createdBy, ""),
    },
    {
      accessorKey: "bankReference",
      header,
    },
    {
      accessorKey: "createdAt",
      header,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <RefundActions
          actorName={actorName}
          refund={original}
          permissions={permissions}
          reader={reader}
          onView={() => updateLocation(original.refundId)}
          onVoided={(refund) => updateSelected(refund.refundId, refund)}
        />
      ),
    },
  ];

  const exportFields: Record<string, (refund: Refund) => string> = {
    code: (refund) => [refund.code, refund.bookingCode].join(" · "),
    customerName: (refund) => refund.customerName ?? "",
    tourTitle: (refund) => refund.tourTitle ?? "",
    amount: (refund) => String(refund.amount),
    method: (refund) => t(refund.method),
    reason: (refund) => t(refund.reason),
    status: (refund) => t(refund.voidedAt ? "voided" : "active"),
    occurredAt: (refund) => formatDateTime(refund.occurredAt),
    createdBy: (refund) => staff.names.get(refund.createdBy) ?? "—",
    bankReference: (refund) => refund.bankReference ?? "",
    createdAt: (refund) => formatDateTime(refund.createdAt),
  };

  return { columns, labels, exportFields };
}
