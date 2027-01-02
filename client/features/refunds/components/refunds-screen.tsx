"use client";
import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import type { ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useOperationProgress } from "@/features/sagas/sagas.queries";
import { OperationProgress } from "@/features/sagas/components/operation-progress";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { HttpError } from "@/lib/http";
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
import { replaceSearchParams } from "@/features/dashboard/replace-search-params";
import { selectionExport } from "@/features/dashboard/selection-export";
import { useRefundColumns } from "./refund-columns";

function updateLocation(id?: string) {
  replaceSearchParams({ record: id });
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
  const locale = useLocale();
  const params = useSearchParams();
  const selected = z.uuid().safeParse(params.get("record")).data;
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

  const { columns, labels, exportFields } = useRefundColumns({
    reader,
    actorName,
    permissions,
    staff,
    updateLocation,
    updateSelected,
  });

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

  const csv = selectionExport(table, selectedRows, labels, exportFields);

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
          <DashboardBulkActions
            table={table}
            section="refunds"
            count={selectedRows.length}
          >
            <ExportSelectedButton
              disabled={loading || staff.loading || !csv.hasColumns}
              onClick={() => csv.download("refund-receipts")}
            />
          </DashboardBulkActions>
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
