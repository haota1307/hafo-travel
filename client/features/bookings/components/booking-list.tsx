"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ListFilter } from "lucide-react";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import { DataTableDateRangeFilter } from "@/components/shared/data-table/date-range-filter";
import { DataTableFacetedFilter } from "@/components/shared/data-table/faceted-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { PageError } from "@/components/shared/page-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { HttpError } from "@/lib/http";
import { canReadBookingPayments } from "./booking-payments";
import { useBookings, type BookingReader } from "../bookings.queries";
import {
  bookingFiltersSchema,
  bookingListSortSchema,
  type Booking,
} from "../bookings.schema";
import { replaceSearchParams } from "@/features/dashboard/replace-search-params";
import {
  useBookingColumns,
  type BookingColumnOptions,
} from "./booking-columns";
import {
  readBookingFilters,
  bookingColumnFilters,
  bookingFilterParams,
} from "./booking-list-filters";

const emptyRows: Booking[] = [];

export function BookingList({
  reader,
  permissions,
  ...options
}: Omit<BookingColumnOptions, "canReadPayments"> & {
  reader: BookingReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.booking");
  const refundLabels = useTranslations("dashboard.refund");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [columnSort] = sorting;
  const params = useSearchParams();
  const canReadPayments = canReadBookingPayments(permissions);

  const filters = readBookingFilters(params, canReadPayments);
  const { columnFilters, createdRange, departureRange } =
    bookingColumnFilters(filters);
  const sort = columnSort
    ? bookingListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
      })
    : undefined;
  const searching = search.trim() !== debouncedSearch;
  const list = useBookings(
    reader,
    locale,
    pagination.pageIndex + 1,
    pagination.pageSize,
    debouncedSearch,
    !searching,
    { ...filters, ...sort },
  );
  const loading = searching || list.isPending;
  const rows = searching ? emptyRows : (list.data?.items ?? emptyRows);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (row) => row.id,
    JSON.stringify([
      reader.actorId,
      reader.roleId,
      locale,
      search.trim(),
      filters,
    ]),
  );

  const { columns, labels, exportSelected } = useBookingColumns({
    ...options,
    canReadPayments,
  });

  const departures = list.data?.filterDepartures ?? [];
  const tours = Array.from(
    new Map(
      departures.map((trip) => [
        trip.tourId,
        { value: trip.tourId, label: trip.tourTitle },
      ]),
    ).values(),
  );
  const additionalFilters = [
    {
      columnId: "tourTitle",
      title: t("tour"),
      options: tours,
    },
    ...(canReadPayments
      ? [
          {
            columnId: "paymentStatus",
            title: t("paymentStatus"),
            options: bookingFiltersSchema.shape.paymentStatus
              .unwrap()
              .options.map((value) => ({ value, label: t(value) })),
          },
          {
            columnId: "refundStatus",
            title: refundLabels("refundStatus"),
            options: bookingFiltersSchema.shape.refundStatus
              .unwrap()
              .options.map((value) => ({ value, label: refundLabels(value) })),
          },
        ]
      : []),
  ];
  const additionalFilterCount =
    additionalFilters.filter(({ columnId }) =>
      columnFilters.some(({ id }) => id === columnId),
    ).length + Number(Boolean(createdRange));
  const table = useDataTable({
    columns,
    data: rows,
    rowSelection,
    getRowId: (item) => item.id,
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: searching ? undefined : list.data?.total,
    initialColumnVisibility: {
      tourTitle: false,
      paymentStatus: false,
      refundStatus: false,
      createdAt: false,
      holdExpiresAt: false,
      createdBy: false,
    },
    columnFilters: {
      state: columnFilters,
      onChange: (update) => {
        const next =
          typeof update === "function" ? update(columnFilters) : update;

        replaceSearchParams(bookingFilterParams(next));
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    globalFilter: { state: search, onChange: setSearch },
    pagination: { state: pagination, onChange: setPagination },
  });

  return list.isError && !searching ? (
    <PageError
      status={list.error instanceof HttpError ? list.error.status : undefined}
      onRetry={() => list.refetch()}
      retrying={list.isFetching}
    />
  ) : (
    <div className="grid gap-4" aria-busy={loading || list.isFetching}>
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id] ?? id}
        filters={[
          {
            columnId: "status",
            title: t("status"),
            maxSelections: 1,
            options: bookingFiltersSchema.shape.status
              .unwrap()
              .options.map((value) => ({ value, label: t(value) })),
          },
          {
            columnId: "customerRequest",
            title: t("requests.count", {
              count: list.data?.pendingCustomerRequestCount ?? 0,
            }),
            maxSelections: 1,
            options: [{ value: "pending", label: t("requests.pending") }],
          },
        ]}
        searchPlaceholder={t("search")}
        searchMaxLength={100}
      >
        <DataTableDateRangeFilter
          title={t("date")}
          container={container}
          value={departureRange}
          onChange={(value) =>
            table.getColumn("departureDate")?.setFilterValue(value)
          }
        />
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-md border-dashed px-2.5 text-sm shadow-xs"
                aria-label={
                  additionalFilterCount > 0
                    ? t("moreFiltersActive", {
                        count: additionalFilterCount,
                      })
                    : undefined
                }
              />
            }
          >
            <ListFilter />
            {t("moreFilters")}
            {additionalFilterCount > 0 && (
              <Badge variant="secondary" className="rounded-sm px-1">
                {additionalFilterCount}
              </Badge>
            )}
          </PopoverTrigger>
          {container && (
            <PopoverContent
              portalContainer={container}
              align="end"
              className="w-80 max-w-[calc(100vw-2rem)]"
            >
              <PopoverTitle className="sr-only">
                {t("moreFilters")}
              </PopoverTitle>
              <div className="flex flex-wrap gap-2">
                {additionalFilters.map(({ columnId, title, options }) => (
                  <DataTableFacetedFilter
                    key={columnId}
                    container={container}
                    column={table.getColumn(columnId)}
                    title={title}
                    options={options}
                    maxSelections={1}
                  />
                ))}
                <DataTableDateRangeFilter
                  title={t("bookingDate")}
                  container={container}
                  value={createdRange}
                  onChange={(value) =>
                    table.getColumn("createdAt")?.setFilterValue(value)
                  }
                />
              </div>
            </PopoverContent>
          )}
        </Popover>
      </DataTableToolbar>
      <DataTableGrid
        table={table}
        empty={loading ? <p role="status">{t("loading")}</p> : t("empty")}
      />
      <DataTablePagination
        table={table}
        container={container}
        disabled={loading}
      />
      <DashboardBulkActions
        table={table}
        section="bookings"
        count={selected.length}
      >
        <ExportSelectedButton onClick={() => exportSelected(table, selected)} />
      </DashboardBulkActions>
    </div>
  );
}
