"use client";

import { useSearchParams } from "next/navigation";
import { Ban, Download } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import type { ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { downloadCsv } from "@/lib/download-csv";
import { HttpError } from "@/lib/http";
import { useAccountNames } from "@/features/users/use-account-names";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

import {
  useBulkCancelPayments,
  usePayments,
  type PaymentReader,
} from "../payments.queries";
import {
  paymentFiltersSchema,
  transactionFiltersSchema,
  transactionSchema,
  paymentMethodSchema,
  paymentTypeSchema,
  paymentSchema,
  type PaymentRecord,
  type PaymentKind,
} from "../payments.schema";
import { PaymentSheet, PaymentStatusBadge } from "./payment-sheet";
import { PaymentActions, PaymentCancellationDialog } from "./payment-actions";
import { CreatePayment } from "./create-payment";
import { SyncTransactions } from "./sync-transactions";

function recordId(record: PaymentRecord) {
  return "transactionId" in record ? record.transactionId : record.paymentId;
}

function updateLocation(id?: string) {
  const url = new URL(window.location.href);

  url.searchParams.delete("tab");

  if (id) {
    url.searchParams.set("record", id);
  } else {
    url.searchParams.delete("record");
  }

  window.history.replaceState(null, "", url);
}

type PaymentsScreenProps = {
  kind: PaymentKind;
  reader: PaymentReader;
  permissions: string[];
};

export function PaymentsScreen({
  kind,
  reader,
  permissions,
}: PaymentsScreenProps) {
  const dashboard = useTranslations("dashboard");
  const t = useTranslations("dashboard.payment");
  const params = useSearchParams();
  const id = z.uuid().safeParse(params.get("record")).data;
  const receipts = kind === "transactions";
  const page = receipts ? "transactions" : "payments";
  const access = usePagePermissions(page, permissions);
  const canRead = access.canView;
  const queue = usePayments(
    reader,
    "transactions",
    1,
    1,
    { status: "RECONCILIATION_REQUIRED" },
    canRead && receipts,
    true,
  );

  if (!canRead) {
    return <PageError status={403} />;
  }

  return (
    <>
      <PageHeading
        title={dashboard(`nav.${page}`)}
        description={dashboard(`descriptions.${page}`)}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {receipts ? (
              <>
                {queue.data && queue.data.total > 0 && (
                  <StatusBadge tone="warning" className="tabular-nums">
                    {t("toReconcile", { count: queue.data.total })}
                  </StatusBadge>
                )}
                {access.can("payment.sync") && (
                  <SyncTransactions reader={reader} />
                )}
              </>
            ) : (
              <CreatePayment
                reader={reader}
                permissions={permissions}
                onCreated={(payment) => updateLocation(payment.paymentId)}
              />
            )}
          </div>
        }
      />
      <PaymentList reader={reader} permissions={permissions} kind={kind} />
      {id && (
        <PaymentSheet
          onReissued={updateLocation}
          permissions={permissions}
          reader={reader}
          kind={kind}
          id={id}
          onClose={() => updateLocation()}
        />
      )}
    </>
  );
}

function PaymentList({ reader, permissions, kind }: PaymentsScreenProps) {
  const t = useTranslations("dashboard.payment");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const receipts = kind === "transactions";
  const access = usePagePermissions(
    receipts ? "transactions" : "payments",
    permissions,
  );
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [sorting, setSorting] = useState<SortingState>([
    { id: receipts ? "occurredAt" : "createdAt", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const searching = search.trim() !== debouncedSearch;
  const [sort] = sorting;

  function selected(id: string) {
    const value = columnFilters.find((filter) => filter.id === id)?.value;

    return Array.isArray(value) ? value[0] : undefined;
  }

  function range(id: string) {
    return columnFilters.find((filter) => filter.id === id)?.value as
      DateRangeFilterValue | undefined;
  }

  const created = range("createdAt");
  const expires = range("expiresAt");
  const occurred = range("occurredAt");
  const commonFilters = {
    sortBy: sort.id,
    sortOrder: sort.desc ? "desc" : "asc",
    search: debouncedSearch || undefined,
    method: selected("method"),
    status: selected("status"),
  };
  const filters = receipts
    ? transactionFiltersSchema.parse({
        ...commonFilters,
        occurredFrom: occurred?.from || undefined,
        occurredTo: occurred?.to || undefined,
      })
    : paymentFiltersSchema.parse({
        ...commonFilters,
        paymentType: selected("paymentType"),
        createdFrom: created?.from || undefined,
        createdTo: created?.to || undefined,
        expiresFrom: expires?.from || undefined,
        expiresTo: expires?.to || undefined,
      });
  const list = usePayments(
    reader,
    kind,
    pagination.pageIndex + 1,
    pagination.pageSize,
    filters,
    !searching,
    true,
  );
  const loading = searching || list.isPending;
  const rows = searching ? [] : (list.data?.items ?? []);
  const { selected: selectedRows, rowSelection } =
    usePagedRowSelection<PaymentRecord>(
      rows,
      recordId,
      JSON.stringify([reader, kind, search.trim(), columnFilters]),
    );
  const canCancel = !receipts && access.can("payment.cancel");
  const pendingIds = selectedRows.flatMap((row) =>
    !("transactionId" in row) &&
    row.method === "transfer" &&
    row.status === "PENDING"
      ? [row.paymentId]
      : [],
  );
  const [cancelling, setCancelling] = useState<string[]>([]);
  const cancel = useBulkCancelPayments(reader);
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
        ? (accounts.names.get(row.collectedBy) ?? "")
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
          : (accounts.names.get(row.createdBy) ?? "")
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

  if (rows.length > 0) {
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

  const table = useDataTable({
    columns,
    data: rows,
    rowSelection,
    getRowId: recordId,
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: searching ? undefined : list.data?.total,
    initialColumnVisibility: receipts
      ? { bankCode: false, referenceCode: false, collectedBy: false }
      : { expiresAt: false, paidAt: false, createdBy: false },
    globalFilter: { state: search, onChange: setSearch },
    columnFilters: { state: columnFilters, onChange: setColumnFilters },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    pagination: { state: pagination, onChange: setPagination },
  });

  const showActors = table
    .getColumn(receipts ? "collectedBy" : "createdBy")
    ?.getIsVisible();
  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    showActors
      ? [...rows, ...selectedRows].map((row) =>
          "transactionId" in row ? row.collectedBy : row.createdBy,
        )
      : [],
    !receipts,
  );

  function exportSelected() {
    const visible = table
      .getVisibleLeafColumns()
      .filter(({ id }) => Object.hasOwn(fields, id));

    downloadCsv(receipts ? "payment-transactions" : "payment-requests", [
      visible.map(({ id }) => labels[id]),
      ...selectedRows.map((row) => visible.map(({ id }) => fields[id](row))),
    ]);
    table.resetRowSelection();
  }

  if (list.isError && !searching) {
    return (
      <PageError
        status={list.error instanceof HttpError ? list.error.status : undefined}
        onRetry={() => list.refetch()}
        retrying={list.isFetching}
      />
    );
  }

  const filtered = Boolean(debouncedSearch || columnFilters.length);
  const canCreate = access.can("payment.create");
  const canCollect = access.can("payment.collect_cash");

  return (
    <div
      className="@container grid w-full min-w-0 gap-4"
      aria-busy={loading || list.isFetching}
    >
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id] ?? id}
        searchPlaceholder={t(
          receipts ? "transactionPlaceholder" : "requestPlaceholder",
        )}
        fullWidthSearchOnMobile
        searchHint={t(receipts ? "searchTransactions" : "searchRequests")}
        searchMaxLength={100}
        filters={[
          ...(receipts
            ? []
            : [
                {
                  columnId: "paymentType",
                  title: labels.paymentType,
                  maxSelections: 1,
                  options: paymentTypeSchema.options.map((value) => ({
                    value,
                    label: t(value),
                  })),
                },
              ]),
          {
            columnId: "method",
            title: labels.method,
            maxSelections: 1,
            options: paymentMethodSchema.options.map((value) => ({
              value,
              label: dashboard(`methods.${value}`),
            })),
          },
          {
            columnId: "status",
            title: labels.status,
            maxSelections: 1,
            options: (receipts
              ? transactionSchema
              : paymentSchema
            ).shape.status.options.map((value) => ({
              value,
              label: t(value),
            })),
          },
        ]}
      >
        <DataTableDateRangeFilter
          title={receipts ? t("transactionDate") : labels.createdAt}
          container={container}
          value={receipts ? occurred : created}
          onChange={(value) =>
            table
              .getColumn(receipts ? "occurredAt" : "createdAt")
              ?.setFilterValue(value)
          }
        />
        {!receipts && (
          <DataTableDateRangeFilter
            title={t("expiryDate")}
            container={container}
            value={expires}
            onChange={(value) =>
              table.getColumn("expiresAt")?.setFilterValue(value)
            }
          />
        )}
      </DataTableToolbar>
      <DataTableGrid
        table={table}
        empty={
          <div className="sticky start-2 w-[calc(100cqw-1.25rem)] whitespace-normal">
            {loading ? (
              <p role="status">{t("loading")}</p>
            ) : filtered ? (
              dashboard("noResults")
            ) : (
              <div className="grid gap-1 py-4">
                <p className="font-medium">
                  {t(receipts ? "emptyTransactions" : "emptyRequests")}
                </p>
                {receipts ? (
                  <p className="text-muted-foreground">
                    {t("transactionHint")}
                  </p>
                ) : (
                  (canCreate || canCollect) && (
                    <p className="text-muted-foreground">
                      {t(
                        canCreate && canCollect
                          ? "collectionHint"
                          : canCreate
                            ? "transferHint"
                            : "cashHint",
                      )}
                    </p>
                  )
                )}
              </div>
            )}
          </div>
        }
      />
      {list.data && list.data.total > 0 && (
        <DataTablePagination
          table={table}
          container={container}
          disabled={loading}
        />
      )}
      <DataTableBulkActions
        count={selectedRows.length}
        entity={dashboard("bulkEntity", {
          section: receipts ? "payments" : "requests",
          count: selectedRows.length,
        })}
        container={container}
        onClear={() => table.resetRowSelection()}
      >
        <LabeledTooltip
          label={dashboard("exportSelected")}
          portalContainer={container}
        >
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label={dashboard("exportSelected")}
            onClick={exportSelected}
          >
            <Download />
          </Button>
        </LabeledTooltip>
        {canCancel && pendingIds.length > 0 && (
          <LabeledTooltip label={t("bulkCancel")} portalContainer={container}>
            <Button
              variant="destructive"
              size="icon"
              className="size-8"
              aria-label={t("bulkCancel")}
              onClick={() => setCancelling(pendingIds)}
            >
              <Ban />
            </Button>
          </LabeledTooltip>
        )}
      </DataTableBulkActions>
      {canCancel && cancelling.length > 0 && (
        <PaymentCancellationDialog
          title={t("bulkCancel")}
          description={t("bulkCancelDescription", {
            count: cancelling.length,
          })}
          pending={cancel.isPending}
          close={() => setCancelling([])}
          submit={async ({ reason }) => {
            try {
              const results = await cancel.mutateAsync({
                paymentIds: cancelling,
                reason,
              });
              const success = results.filter(
                ({ cancelled }) => cancelled,
              ).length;
              const failed = results.length - success;

              toast.add({
                type: failed ? "warning" : "success",
                title: t("bulkCancelResult", { success, failed }),
              });
              setCancelling([]);
              table.resetRowSelection();
            } catch {
              toast.add({ type: "error", title: t("bulkCancelFailed") });
            }
          }}
        />
      )}
    </div>
  );
}
