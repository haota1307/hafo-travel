"use client";
import { useFormatter, useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import type { PaymentReader } from "../payments.queries";
import type { PaymentRecord } from "../payments.schema";
import { PaymentStatusBadge } from "./payment-sheet";
import { PaymentActions } from "./payment-actions";

export function recordId(record: PaymentRecord) {
  return "transactionId" in record ? record.transactionId : record.paymentId;
}

export function usePaymentColumns({
  reader,
  permissions,
  receipts,
  hasRows,
  updateLocation,
  accountName,
}: {
  reader: PaymentReader;
  permissions: string[];
  receipts: boolean;
  hasRows: boolean;
  updateLocation: (id: string) => void;
  accountName: (id: string) => string | undefined;
}) {
  const t = useTranslations("dashboard.payment");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const labels: Record<string, string> = {
    transactionId: dashboard("primary.payments"),
    paymentCode: t("paymentCode"),
    customerName: t("name"),
    paymentType: t("paymentType"),
    method: dashboard("fields.method"),
    amount: receipts ? t("receivedAmount") : dashboard("fields.amount"),
    occurredAt: t("occurredAt"),
    bankCode: t("bankCode"),
    referenceCode: t("referenceCode"),
    collectedBy: t("collectedBy"),
    createdAt: t("createdAt"),
    status: t(receipts ? "reconciliation" : "status"),
    expiresAt: t("expiresAt"),
    paidAt: t("paidAt"),
    createdBy: t("createdBy"),
  };
  const header: ColumnDef<PaymentRecord>["header"] = ({ column }) => (
    <DataTableColumnHeader
      column={column}
      container={container}
      title={labels[column.id]}
    />
  );
  const fields: Record<string, (row: PaymentRecord) => string> = {
    transactionId: recordId,
    paymentCode: (row) =>
      [row.paymentCode, row.bookingCode ?? row.referenceId]
        .filter(Boolean)
        .join(" · "),
    customerName: (row) => row.customerName ?? "",
    paymentType: (row) =>
      "paymentType" in row && row.paymentType ? t(row.paymentType) : "",
    method: (row) =>
      dashboard(row.method === "cash" ? "methods.cash" : "methods.transfer"),
    amount: (row) => String(row.amount),
    status: (row) =>
      "cashVoided" in row && row.cashVoided ? t("cashVoided") : t(row.status),
    occurredAt: (row) =>
      "occurredAt" in row ? formatDateTime(row.occurredAt) : "",
    bankCode: (row) => ("bankCode" in row ? row.bankCode : ""),
    referenceCode: (row) =>
      "referenceCode" in row ? (row.referenceCode ?? "") : "",
    collectedBy: (row) =>
      "collectedBy" in row && row.collectedBy
        ? (accountName(row.collectedBy) ?? "")
        : "",
    createdAt: (row) =>
      "createdAt" in row ? formatDateTime(row.createdAt) : "",
    expiresAt: (row) =>
      "expiresAt" in row && row.method !== "cash"
        ? formatDateTime(row.expiresAt)
        : "",
    paidAt: (row) =>
      "paidAt" in row && row.paidAt ? formatDateTime(row.paidAt) : "",
    createdBy: (row) =>
      "createdBy" in row && row.createdBy
        ? row.createdBy === "system"
          ? t("system")
          : (accountName(row.createdBy) ?? "")
        : "",
  };
  const dataCell: ColumnDef<PaymentRecord>["cell"] = ({ row, column }) =>
    fields[column.id](row.original);
  const columns: ColumnDef<PaymentRecord>[] = [
    {
      accessorKey: "paymentCode",
      enableHiding: false,
      header,
      cell: ({ row: { original } }) => {
        const code = (
          <>
            {original.paymentCode && (
              <span className="shrink-0 font-medium">
                {original.paymentCode}
              </span>
            )}
            <span className="truncate text-muted-foreground">
              {original.bookingCode ?? original.referenceId}
            </span>
          </>
        );

        return "transactionId" in original ? (
          <span className="inline-flex max-w-80 items-baseline gap-2">
            {code}
          </span>
        ) : (
          <button
            type="button"
            className="inline-flex max-w-80 items-baseline gap-2 text-start hover:text-table-action focus-visible:text-table-action"
            onClick={() => updateLocation(original.paymentId)}
          >
            {code}
          </button>
        );
      },
    },
    {
      accessorKey: "customerName",
      header,
      cell: dataCell,
    },
    {
      accessorKey: "method",
      header,
      cell: dataCell,
    },
    {
      accessorKey: "amount",
      enableSorting: true,
      header,
      cell: ({ row }) => format.number(row.original.amount, vndFormatOptions),
    },
    {
      accessorKey: receipts ? "occurredAt" : "createdAt",
      enableSorting: true,
      header,
      cell: dataCell,
    },
    {
      accessorKey: "status",
      header,
      cell: ({ row }) => <PaymentStatusBadge record={row.original} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <PaymentActions
          record={original}
          reader={reader}
          permissions={permissions}
          onView={() => updateLocation(recordId(original))}
          onReissued={updateLocation}
        />
      ),
    },
  ];

  if (receipts) {
    columns.unshift({
      accessorKey: "transactionId",
      header,
      cell: ({ row: { original } }) => (
        <LabeledTooltip label={recordId(original)} portalContainer={container}>
          <button
            type="button"
            className="max-w-48 truncate font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => updateLocation(recordId(original))}
          >
            {recordId(original)}
          </button>
        </LabeledTooltip>
      ),
    });
    columns.splice(
      -1,
      0,
      ...(["bankCode", "referenceCode", "collectedBy"] as const).map<
        ColumnDef<PaymentRecord>
      >((accessorKey) => ({
        accessorKey,
        header,
        cell: dataCell,
      })),
    );
  } else {
    columns.splice(2, 0, {
      accessorKey: "paymentType",
      header,
      cell: dataCell,
    });

    columns.splice(
      -1,
      0,
      {
        accessorKey: "expiresAt",
        enableSorting: true,
        header,
        cell: dataCell,
      },
      {
        accessorKey: "paidAt",
        header,
        cell: dataCell,
      },
      {
        accessorKey: "createdBy",
        header,
        cell: dataCell,
      },
    );
  }

  if (hasRows) {
    columns.unshift(
      createSelectionColumn<PaymentRecord>(
        common("selectAll"),
        (row) =>
          common("selectRow") +
          " · " +
          ("transactionId" in row ? row.transactionId : row.paymentCode),
      ),
    );
  }

  return { columns, labels, fields };
}
