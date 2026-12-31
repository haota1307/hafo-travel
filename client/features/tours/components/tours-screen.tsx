"use client";

import { useTourDuration } from "@/features/tours/use-tour-duration";
import { useState } from "react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { Download, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { useRouter } from "@/i18n/navigation";
import { downloadCsv } from "@/lib/download-csv";
import { HttpError } from "@/lib/http";
import { useDeleteTours, useTours, type TourReader } from "../tours.queries";
import {
  TOUR_BULK_DELETE_LIMIT,
  TourListSortSchema,
  TourStatusSchema,
  type TourLocale,
  type TourSummary,
} from "../tours.schema";
import {
  getTourVersionStatus,
  useTourColumns,
  type TourRowAction,
} from "./tour-columns";
import { CreateTourSheet, EditTourSheet } from "./tour-information-sheet";

const emptyTours: TourSummary[] = [];

export function ToursScreen({
  reader,
  permissions,
}: {
  reader: TourReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard");
  const labels = useTranslations("tourManagement");
  const common = useTranslations("template");
  const formatDuration = useTourDuration();
  const locale = useLocale() as TourLocale;
  const params = useSearchParams();
  const router = useRouter();
  const { container } = useDashboardLayout();
  const { search, debouncedSearch, setSearch } = useDebounceSearch();
  const [create, setCreate] = useState(false);
  const [editing, setEditing] = useState<{
    tour: TourSummary;
    language: TourLocale;
  }>();
  const [deletion, setDeletion] = useState<TourSummary[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnSort] = sorting;
  const sort = columnSort
    ? TourListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
      })
    : undefined;
  const access = usePagePermissions("tours", permissions);
  const canRead = access.canView;
  const canEdit = access.can("tour.update");
  const canDelete = access.canDelete;
  const searching = search.trim() !== debouncedSearch;
  const statusParams = params.getAll("status");
  const statuses = TourStatusSchema.options.filter((status) =>
    statusParams.includes(status),
  );
  const tours = useTours(
    reader,
    {
      locale,
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      status: statuses.length === 1 ? statuses[0] : undefined,
      sort,
    },
    canRead && !searching,
  );
  const remove = useDeleteTours(reader);
  const rows = searching ? emptyTours : (tours.data?.items ?? emptyTours);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (tour) => tour.id,
    JSON.stringify([locale, search.trim(), statuses]),
  );

  function requestDelete(targets: TourSummary[]) {
    if (targets.length > TOUR_BULK_DELETE_LIMIT) {
      toast.add({
        type: "error",
        title: labels("deleteLimit", { count: TOUR_BULK_DELETE_LIMIT }),
      });

      return;
    }

    setDeletion(targets);
  }

  function onAction(action: TourRowAction, tour: TourSummary) {
    if (action === "delete") {
      requestDelete([tour]);

      return;
    }

    const language = tour.locales.some(
      (entry) => entry.locale === locale && entry.version > 0,
    )
      ? locale
      : "vi";

    if (action === "information") {
      setEditing({ tour, language });

      return;
    }

    router.push({
      pathname: `/dashboard/tours/${tour.id}`,
      query: { language, ...(action === "view" ? { mode: "view" } : {}) },
    });
  }

  const columns = useTourColumns({ container, canEdit, canDelete, onAction });
  const columnFilters: ColumnFiltersState = statuses.length
    ? [{ id: "status", value: statuses }]
    : [];
  const columnLabels: Record<string, string> = {
    title: labels("title"),
    locationLabel: labels("locationLabel"),
    durationDays: t("fields.duration"),
    vi: "VI",
    en: "EN",
  };
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    initialColumnVisibility: { status: false },
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowSelection,
    rowCount: searching ? undefined : tours.data?.total,
    pagination: { state: pagination, onChange: setPagination },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    globalFilter: { state: search, onChange: setSearch },
    columnFilters: {
      state: columnFilters,
      onChange: (update) => {
        const filters =
          typeof update === "function" ? update(columnFilters) : update;
        const values = filters.find(({ id }) => id === "status")?.value as
          string[] | undefined;
        const url = new URL(window.location.href);

        url.searchParams.delete("status");

        for (const value of values ?? []) {
          url.searchParams.append("status", value);
        }

        window.history.replaceState(null, "", url);
      },
    },
  });

  function exportSelected() {
    const fields = [
      { id: "title", get: (tour: TourSummary) => tour.title },
      { id: "locationLabel", get: (tour: TourSummary) => tour.locationLabel },
      {
        id: "durationDays",
        get: formatDuration,
      },
      ...(["vi", "en"] as const).map((language) => ({
        id: language,
        get: (tour: TourSummary) => {
          const status = getTourVersionStatus(
            tour.locales.find((entry) => entry.locale === language),
          );

          return status === "published"
            ? t("statuses.published")
            : labels(status);
        },
      })),
    ].filter(({ id }) => table.getColumn(id)?.getIsVisible());

    downloadCsv("tours", [
      ["ID", ...fields.map(({ id }) => columnLabels[id])],
      ...selected.map((tour) => [
        tour.id,
        ...fields.map(({ get }) => get(tour)),
      ]),
    ]);
    table.resetRowSelection();
  }

  function confirmDeletion() {
    remove.mutate(
      deletion.map(({ id }) => id),
      {
        onSuccess: ({ deleted }, ids) => {
          const removed = new Set(ids);

          rowSelection.onChange((current) =>
            Object.fromEntries(
              Object.entries(current).filter(([id]) => !removed.has(id)),
            ),
          );

          if (editing && removed.has(editing.tour.id)) {
            setEditing(undefined);
          }

          setDeletion([]);
          toast.add({
            type: "success",
            title: labels("deleted", { count: deleted }),
          });
        },
        onError: () =>
          toast.add({ type: "error", title: labels("deleteFailed") }),
      },
    );
  }

  if (!canRead) {
    return <PageError status={403} />;
  }

  const loading = searching || tours.isPending;

  return (
    <>
      <PageHeading
        title={t("nav.tours")}
        description={t("descriptions.tours")}
        action={
          access.canCreate && (
            <Button onClick={() => setCreate(true)}>
              <Plus /> {labels("create")}
            </Button>
          )
        }
      />
      {tours.isError && !searching ? (
        <PageError
          status={
            tours.error instanceof HttpError ? tours.error.status : undefined
          }
          onRetry={() => tours.refetch()}
          retrying={tours.isFetching}
        />
      ) : (
        <div
          className="flex flex-1 flex-col gap-4 has-[[role=toolbar]]:pb-16"
          aria-busy={loading || tours.isFetching}
        >
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => columnLabels[id] ?? id}
            searchPlaceholder={t("filterSearch")}
            searchMaxLength={100}
            filters={[
              {
                columnId: "status",
                title: t("status"),
                counts: new Map(
                  tours.data?.statusCounts.map(({ status, count }) => [
                    status,
                    count,
                  ]),
                ),
                options: TourStatusSchema.options.map((value) => ({
                  value,
                  label:
                    value === "published"
                      ? t("statuses.published")
                      : labels("draft"),
                })),
              },
            ]}
          />
          <DataTableGrid
            table={table}
            empty={
              loading ? (
                <p role="status">{common("loading")}</p>
              ) : (
                t("noResults")
              )
            }
          />
          <DataTablePagination
            table={table}
            container={container}
            disabled={loading}
          />
          <DataTableBulkActions
            container={container}
            count={selected.length}
            entity={t("bulkEntity", {
              section: "tours",
              count: selected.length,
            })}
            onClear={() => table.resetRowSelection()}
          >
            <LabeledTooltip
              label={t("exportSelected")}
              portalContainer={container}
            >
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={t("exportSelected")}
                onClick={exportSelected}
              >
                <Download />
              </Button>
            </LabeledTooltip>
            {canDelete && (
              <LabeledTooltip
                label={labels("delete")}
                portalContainer={container}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 text-destructive"
                  aria-label={labels("delete")}
                  onClick={() => requestDelete(selected)}
                >
                  <Trash2 />
                </Button>
              </LabeledTooltip>
            )}
          </DataTableBulkActions>
        </div>
      )}
      {create && (
        <CreateTourSheet
          permissions={permissions}
          reader={reader}
          onClose={() => setCreate(false)}
        />
      )}
      {canEdit && editing && (
        <EditTourSheet
          permissions={permissions}
          reader={reader}
          tour={editing.tour}
          initialLanguage={editing.language}
          onClose={() => setEditing(undefined)}
          onDelete={canDelete ? () => requestDelete([editing.tour]) : undefined}
        />
      )}
      {canDelete && deletion.length > 0 && (
        <ConfirmDialog
          portalContainer={container}
          title={labels("delete")}
          subject={deletion.length === 1 ? deletion[0].title : undefined}
          description={labels("deleteDescription", { count: deletion.length })}
          cancelLabel={common("cancel")}
          confirmLabel={labels("delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeletion([])}
          onConfirm={confirmDeletion}
        />
      )}
    </>
  );
}
