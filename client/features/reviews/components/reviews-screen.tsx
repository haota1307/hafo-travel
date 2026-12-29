"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  DataTableDateRangeFilter,
  type DateRangeFilterValue,
} from "@/components/shared/data-table/date-range-filter";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { useReviews, type ReviewReader } from "../reviews.queries";
import {
  ReviewListQuerySchema,
  ReviewStatusSchema,
  type Review,
  type ReviewList,
} from "../reviews.schema";
import { ReviewSheet, ReviewStatus } from "./review-sheet";

const emptyRows: Review[] = [];
const noFacetCounts = new Map<string, number>();
const ratings = [5, 4, 3, 2, 1];

function ReviewStatistics({
  total,
  summary,
}: Pick<ReviewList, "total" | "summary">) {
  const t = useTranslations("reviews");
  const format = useFormatter();

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-[1fr_1fr_2fr]">
      <Card className="justify-center">
        <CardContent className="grid gap-2">
          <p className="text-muted-foreground">{t("total")}</p>
          <p className="text-2xl font-semibold tabular-nums">
            {format.number(total)}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("publicCount", { count: summary.total })}
          </p>
        </CardContent>
      </Card>
      <Card className="justify-center">
        <CardContent className="grid gap-2">
          <p className="text-muted-foreground">{t("average")}</p>
          <p className="text-2xl font-semibold tabular-nums">
            {summary.average
              ? format.number(summary.average, { maximumFractionDigits: 1 })
              : "—"}
            <span className="text-sm font-normal text-muted-foreground">
              /5
            </span>
          </p>
        </CardContent>
      </Card>
      <Card className="col-span-2 lg:col-span-1">
        <CardContent>
          <ul
            aria-label={t("distribution")}
            className="grid gap-1 text-xs tabular-nums"
          >
            {ratings.map((rating) => {
              const count = summary.distribution[rating - 1];

              return (
                <li className="flex items-center gap-2" key={rating}>
                  <span className="inline-flex items-center gap-1">
                    {rating}
                    <Star
                      className="size-3 fill-current text-amber-500"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="h-1.5 grow overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{
                        width: `${summary.total ? (count * 100) / summary.total : 0}%`,
                      }}
                    />
                  </span>
                  <span className="min-w-5 text-end">
                    {format.number(count)}
                  </span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export function ReviewsScreen({
  reader,
  permissions,
}: {
  reader: ReviewReader;
  permissions: string[];
}) {
  const t = useTranslations("reviews");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const access = usePagePermissions("reviews", permissions);
  const [selectedId, setSelectedId] = useState<string>();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const searching = search.trim() !== debouncedSearch;
  const sort = sorting[0];
  const range = filters.find(({ id }) => id === "createdAt")?.value as
    DateRangeFilterValue | undefined;

  function selectedValue(column: string) {
    const values = filters.find(({ id }) => id === column)?.value;

    return Array.isArray(values) ? values[0] : undefined;
  }

  const query = useReviews(
    reader,
    ReviewListQuerySchema.parse({
      locale,
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      tourId: selectedValue("tourTitle"),
      status: selectedValue("status"),
      rating: selectedValue("rating"),
      createdFrom: range?.from || undefined,
      createdTo: range?.to || undefined,
      sortBy: sort?.id,
      sortOrder: sort && (sort.desc ? "desc" : "asc"),
    }),
    access.canView && !searching,
  );
  const data = searching || query.isError ? undefined : query.data;
  const rows = data?.items ?? emptyRows;
  const selected = rows.find((row) => row.id === selectedId);
  const labels: Record<string, string> = {
    authorName: t("author"),
    tourTitle: t("tour"),
    rating: t("rating"),
    comment: t("comment"),
    createdAt: t("createdAt"),
    status: dashboard("status"),
  };
  const header: ColumnDef<Review>["header"] = ({ column }) => (
    <DataTableColumnHeader
      column={column}
      container={container}
      title={labels[column.id]}
    />
  );
  const columns: ColumnDef<Review>[] = [
    {
      accessorKey: "authorName",
      header: labels.authorName,
      enableHiding: false,
      cell: ({ row }) => (
        <button
          type="button"
          className="block max-w-48 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
          onClick={() => setSelectedId(row.original.id)}
        >
          {row.original.authorName || t("unknownAuthor")}
        </button>
      ),
    },
    {
      accessorKey: "tourTitle",
      header,
      enableSorting: true,
      cell: ({ row }) => (
        <div className="max-w-52 truncate">{row.original.tourTitle}</div>
      ),
    },
    {
      accessorKey: "rating",
      header,
      enableSorting: true,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1">
          {row.original.rating}
          <Star
            className="size-4 fill-current text-amber-500"
            aria-hidden="true"
          />
        </span>
      ),
    },
    {
      accessorKey: "comment",
      header: labels.comment,
      cell: ({ row }) => (
        <div className="max-w-64 truncate">{row.original.comment || "—"}</div>
      ),
    },
    {
      accessorKey: "createdAt",
      header,
      enableSorting: true,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: "status",
      header: labels.status,
      cell: ({ row }) => <ReviewStatus status={row.original.status} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      meta: { className: "w-10 text-end" },
      cell: ({ row }) => (
        <DataTableRowActionsMenu
          container={container}
          label={t("actions", {
            name: row.original.authorName || t("unknownAuthor"),
          })}
          actions={[{ id: "view", label: dashboard("viewDetails") }]}
          onAction={() => setSelectedId(row.original.id)}
        />
      ),
    },
  ];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: data?.total,
    pagination: { state: pagination, onChange: setPagination },
    globalFilter: { state: search, onChange: setSearch },
    columnFilters: { state: filters, onChange: setFilters },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
  });

  if (!access.canView) {
    return <PageError status={403} />;
  }

  const loading = searching || query.isPending;

  return (
    <section
      className="grid min-w-0 gap-4"
      aria-busy={loading || query.isFetching}
    >
      <PageHeading
        title={dashboard("nav.reviews")}
        description={t("description")}
      />
      {loading && <Skeleton className="h-68 w-full rounded-xl lg:h-32" />}
      {data && <ReviewStatistics total={data.total} summary={data.summary} />}
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id] ?? id}
        searchPlaceholder={t("search")}
        searchMaxLength={100}
        filters={[
          {
            columnId: "tourTitle",
            title: labels.tourTitle,
            maxSelections: 1,
            options: (data?.tours ?? []).map(({ id, title }) => ({
              value: id,
              label: title,
            })),
          },
          {
            columnId: "rating",
            title: labels.rating,
            maxSelections: 1,
            options: ratings.map((count) => ({
              value: String(count),
              label: t("stars", { count }),
            })),
          },
          {
            columnId: "status",
            title: labels.status,
            counts: noFacetCounts,
            maxSelections: 1,
            options: ReviewStatusSchema.options.map((value) => ({
              value,
              label: t(value),
            })),
          },
        ]}
      >
        <DataTableDateRangeFilter
          title={labels.createdAt}
          container={container}
          value={range}
          onChange={(value) =>
            table.getColumn("createdAt")?.setFilterValue(value)
          }
        />
      </DataTableToolbar>
      {query.isError && !searching ? (
        <PageError
          status={
            query.error instanceof HttpError ? query.error.status : undefined
          }
          description={t("loadFailed")}
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <>
          <DataTableGrid
            table={table}
            empty={
              loading ? (
                <p role="status">{t("loading")}</p>
              ) : filters.length || debouncedSearch ? (
                dashboard("noResults")
              ) : (
                t("empty")
              )
            }
          />
          <DataTablePagination
            table={table}
            container={container}
            disabled={loading}
          />
        </>
      )}
      {selected && (
        <ReviewSheet
          review={selected}
          permissions={permissions}
          onClose={() => setSelectedId(undefined)}
        />
      )}
    </section>
  );
}
