"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import type { ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { Download, Plus } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useOperationProgress } from "@/features/sagas/sagas.queries";
import { OperationProgress } from "@/features/sagas/components/operation-progress";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";

import { downloadCsv } from "@/lib/download-csv";
import { HttpError } from "@/lib/http";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { useAccountNames } from "@/features/users/use-account-names";

import { useRefundDetail, useRefunds } from "../refunds.queries";
import {
  refundBankReferenceMaxLength,
  refundFiltersSchema,
  refundMethods,
  refundReasons,
  refundStatuses,
  type Refund,
} from "../refunds.schema";
import { RefundBookingSelection } from "./refund-booking-selection";
import { RefundActions } from "./refund-actions";
import { RefundDetails, RefundStatusBadge } from "./refund-details";

function updateLocation(id?: string) {
  const url = new URL(window.location.href);

  if (id) {
    url.searchParams.set("record", id);
  } else {
    url.searchParams.delete("record");
  }

  window.history.replaceState(null, "", url);
}

export function RefundsScreen({
  actorName,
  reader,
  permissions,
}: {
  actorName?: string;
  reader: BookingReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.refund");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = useLocale();
  const params = useSearchParams();
  const selected = z.uuid().safeParse(params.get("record")).data;
  const format = useFormatter();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [creating, setCreating] = useState(false);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "occurredAt", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const refundAccess = usePagePermissions("refunds", permissions);
  const bookingAccess = usePagePermissions("bookings", permissions);
  const paymentAccess = usePagePermissions("payments", permissions);
  const canCreate =
    refundAccess.canCreate && bookingAccess.canView && paymentAccess.canView;
  const searching = search.trim() !== debouncedSearch;
  const [sort] = sorting;
  const occurred = columnFilters.find(({ id }) => id === "occurredAt")
    ?.value as DateRangeFilterValue | undefined;

  function selectedFilter(id: string) {
    const value = columnFilters.find((filter) => filter.id === id)?.value;

    return Array.isArray(value) ? value[0] : undefined;
  }

  const filters = refundFiltersSchema.parse({
    search: debouncedSearch || undefined,
    occurredFrom: occurred?.from || undefined,
    occurredTo: occurred?.to || undefined,
    method: selectedFilter("method"),
    reason: selectedFilter("reason"),
    status: selectedFilter("status"),
    createdBy: selectedFilter("createdBy"),
    sortBy: sort?.id,
    sortOrder: sort && (sort.desc ? "desc" : "asc"),
  });
  const list = useRefunds(
    reader,
    pagination.pageIndex + 1,
    pagination.pageSize,
    locale,
    filters,
    !searching,
  );
  const loading = searching || list.isPending || list.isPlaceholderData;
  const filtered = Boolean(debouncedSearch || columnFilters.length);
  const rows = loading ? [] : (list.data?.items ?? []);
  const getRowId = (refund: Refund) => refund.refundId;
  const {
    selected: selectedRows,
    rowSelection,
    updateSelected,
  } = usePagedRowSelection(
    rows,
    getRowId,
    JSON.stringify([reader, locale, search.trim(), columnFilters]),
  );
  const staff = useAccountNames(reader.actorId, actorName, permissions, [
    ...(list.data?.createdByOptions ?? []),
    ...rows.map((row) => row.createdBy),
    ...selectedRows.map((row) => row.createdBy),
  ]);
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

  const table = useDataTable({
    columns,
    data: rows,
    rowSelection,
    getRowId,
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: loading ? undefined : list.data?.total,
    initialColumnVisibility: {
      tourTitle: false,
      reason: false,
      bankReference: false,
      createdAt: false,
    },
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
  const exportColumns = table
    .getVisibleLeafColumns()
    .filter(({ id }) => Object.hasOwn(exportFields, id));

  function exportSelected() {
    downloadCsv("refund-receipts", [
      exportColumns.map(({ id }) => labels[id]),
      ...selectedRows.map((refund) =>
        exportColumns.map(({ id }) => exportFields[id](refund)),
      ),
    ]);
    table.resetRowSelection();
  }

  return (
    <>
      <PageHeading
        title={t("title")}
        description={t("description")}
        action={
          canCreate && (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus />
              {t("create")}
            </Button>
          )
        }
      />
      {list.isError && !searching ? (
        <PageError
          status={
            list.error instanceof HttpError ? list.error.status : undefined
          }
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      ) : (
        <>
          <div
            className="@container grid w-full min-w-0 gap-4"
            aria-busy={loading || list.isFetching}
          >
            <DataTableToolbar
              table={table}
              container={container}
              label={(id) => labels[id] ?? id}
              searchPlaceholder={t("searchPlaceholder")}
              searchHint={t("searchHint")}
              searchMaxLength={refundBankReferenceMaxLength}
              fullWidthSearchOnMobile
              filters={[
                ...(
                  [
                    ["method", refundMethods],
                    ["reason", refundReasons],
                    ["status", refundStatuses],
                  ] as const
                ).map(([id, values]) => ({
                  columnId: id,
                  title: t(id),
                  maxSelections: 1,
                  options: values.map((value) => ({ value, label: t(value) })),
                })),
                {
                  columnId: "createdBy",
                  title: t("createdBy"),
                  maxSelections: 1,
                  options: (list.data?.createdByOptions ?? []).flatMap(
                    (value) => {
                      const label = staff.names.get(value);

                      return label ? [{ value, label }] : [];
                    },
                  ),
                },
              ]}
            >
              <DataTableDateRangeFilter
                title={t("date")}
                container={container}
                value={occurred}
                onChange={(value) =>
                  table.getColumn("occurredAt")?.setFilterValue(value)
                }
              />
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
                    t("empty")
                  )}
                </div>
              }
            />
            {!loading && list.data && list.data.total > 0 && (
              <DataTablePagination
                table={table}
                container={container}
                disabled={list.isFetching}
              />
            )}
          </div>
          <DataTableBulkActions
            count={selectedRows.length}
            entity={dashboard("bulkEntity", {
              section: "refunds",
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
                disabled={
                  loading || staff.loading || exportColumns.length === 0
                }
                onClick={exportSelected}
              >
                <Download />
              </Button>
            </LabeledTooltip>
          </DataTableBulkActions>
        </>
      )}
      {creating && canCreate && (
        <RefundBookingSelection
          reader={reader}
          onClose={() => setCreating(false)}
          onCreated={(refund) => {
            setPagination((current) => ({ ...current, pageIndex: 0 }));
            updateLocation(refund.refundId);
          }}
        />
      )}
      {selected && (
        <RefundSheet
          onVoided={(refund) => updateSelected(refund.refundId, refund)}
          actorName={actorName}
          id={selected}
          reader={reader}
          locale={locale}
          permissions={permissions}
        />
      )}
    </>
  );
}

function RefundSheet({
  onVoided,
  actorName,
  id,
  reader,
  locale,
  permissions,
}: {
  onVoided: (refund: Refund) => void;
  actorName?: string;
  id: string;
  reader: BookingReader;
  locale: string;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.refund");

  const detail = useRefundDetail(reader, id, locale);

  const progress = useOperationProgress(
    "refunds",
    detail.data?.refundId,
    reader,
    permissions,
  );

  return (
    <DashboardSheet onClose={() => updateLocation()}>
      <DashboardSheetHeader
        description={t("title")}
        title={detail.data?.code ?? t("details")}
        badge={detail.data && <RefundStatusBadge refund={detail.data} />}
      />
      <DashboardSheetBody>
        <OperationProgress items={progress.data} />
        {detail.isError ? (
          <PageError
            status={
              detail.error instanceof HttpError
                ? detail.error.status
                : undefined
            }
            onRetry={() => detail.refetch()}
            retrying={detail.isFetching}
          />
        ) : detail.isPending ? (
          <p role="status">{t("loading")}</p>
        ) : (
          <RefundDetails
            actorName={actorName}
            refund={detail.data}
            reader={reader}
            permissions={permissions}
          />
        )}
      </DashboardSheetBody>
      {detail.isSuccess ? (
        <RefundActions
          key={id}
          onVoided={onVoided}
          actorName={actorName}
          refund={detail.data}
          permissions={permissions}
          reader={reader}
          onClose={() => updateLocation()}
        />
      ) : (
        <DashboardSheetFooter onClose={() => updateLocation()} />
      )}
    </DashboardSheet>
  );
}
