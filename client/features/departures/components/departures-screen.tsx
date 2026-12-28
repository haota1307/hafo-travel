"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { Download, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { DepartureOperationStatusBadge } from "@/features/departure-operations/components/departure-operation-status-badge";
import { PassengerProgress } from "@/features/departure-operations/components/passenger-status";
import { departureOperationPath } from "@/features/departure-operations/departure-operations.paths";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { Link } from "@/i18n/navigation";
import { downloadCsv } from "@/lib/download-csv";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  useDeleteDepartures,
  useDepartures,
  useUpdateDepartureStatus,
  type DepartureReader,
} from "../departures.queries";
import {
  DEPARTURE_BULK_LIMIT,
  DepartureListSortSchema,
  DepartureSchema,
  DepartureStatusSchema,
  type Departure,
  type UpdateDepartureStatus,
} from "../departures.schema";
import { DepartureSheet, DepartureStatusBadge } from "./departure-sheet";

const emptyRows: Departure[] = [];

type DepartureRowAction =
  "view" | "edit" | "delete" | "operate" | Departure["status"];

const statusActions = [
  { status: "open", icon: Power },
  { status: "closed", icon: PowerOff },
] as const;

export function DeparturesScreen({
  reader,
  permissions,
}: {
  reader: DepartureReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard");
  const access = usePagePermissions("departures", permissions);
  const canRead = access.canView;
  const operations = usePagePermissions("departure-operations", permissions);

  if (!canRead) {
    return (
      <>
        <PageHeading
          title={t("nav.departures")}
          description={t("descriptions.departures")}
        />
        <PageError status={403} />
      </>
    );
  }

  return (
    <DepartureList
      reader={reader}
      canOperate={operations.canViewDetails}
      canCreate={access.canCreate}
      canEdit={access.canEdit}
      canDelete={access.canDelete}
    />
  );
}

function DepartureList({
  reader,
  canOperate,
  canCreate,
  canEdit,
  canDelete,
}: {
  reader: DepartureReader;
  canOperate: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const format = useFormatter();
  const locale = useLocale();
  const params = useSearchParams();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [creating, setCreating] = useState(false);
  const [statusChange, setStatusChange] = useState<UpdateDepartureStatus>();
  const [deletion, setDeletion] = useState<Departure[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "departureDate", desc: false },
  ]);
  const [columnSort] = sorting;
  const sort = columnSort
    ? DepartureListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
      })
    : undefined;
  const status = DepartureStatusSchema.safeParse(params.get("status")).data;
  const recordId = DepartureSchema.shape.id.safeParse(
    params.get("record"),
  ).data;
  const searching = search.trim() !== debouncedSearch;
  const query = useDepartures(
    reader,
    {
      locale,
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      status,
      sort,
    },
    !searching,
  );
  const updateStatus = useUpdateDepartureStatus(reader);
  const remove = useDeleteDepartures(reader);
  const loading = searching || query.isPending;
  const rows = searching ? emptyRows : (query.data?.items ?? emptyRows);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (row) => row.id,
    JSON.stringify([locale, search.trim(), status]),
  );

  const openRecord = useCallback((id?: string, mode?: "view" | "edit") => {
    const url = new URL(window.location.href);

    if (id) {
      url.searchParams.set("record", id);
    } else {
      url.searchParams.delete("record");
    }
    if (id && mode === "edit") {
      url.searchParams.set("mode", "edit");
    } else {
      url.searchParams.delete("mode");
    }

    window.history.replaceState(null, "", url);
  }, []);

  const requestStatusChange = useCallback(
    (change: UpdateDepartureStatus) => {
      if (change.ids.length > DEPARTURE_BULK_LIMIT) {
        toast.add({
          type: "error",
          title: t("departure.bulk.limit", { count: DEPARTURE_BULK_LIMIT }),
        });

        return;
      }

      setStatusChange(change);
    },
    [t],
  );

  const requestDelete = useCallback(
    (targets: Departure[]) => {
      if (targets.length > DEPARTURE_BULK_LIMIT) {
        toast.add({
          type: "error",
          title: t("departure.deleteLimit", { count: DEPARTURE_BULK_LIMIT }),
        });

        return;
      }

      setDeletion(targets);
    },
    [t],
  );

  const { columns, columnLabels } = useMemo(() => {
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
                ...(canEdit &&
                !original.tourDeleted &&
                original.operationStatus !== "completed" &&
                original.operationStatus !== "departed" &&
                original.operationStatus !== "cancelled"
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
  const columnFilters: ColumnFiltersState = status
    ? [{ id: "status", value: [status] }]
    : [];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (record) => record.id,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowSelection,
    rowCount: searching ? undefined : query.data?.total,
    globalFilter: { state: search, onChange: setSearch },
    pagination: { state: pagination, onChange: setPagination },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((current) => ({ ...current, pageIndex: 0 }));
      },
    },
    columnFilters: {
      state: columnFilters,
      onChange: (update) => {
        const filters =
          typeof update === "function" ? update(columnFilters) : update;
        const value = (
          filters.find(({ id }) => id === "status")?.value as
            string[] | undefined
        )?.[0];
        const url = new URL(window.location.href);

        if (value) {
          url.searchParams.set("status", value);
        } else {
          url.searchParams.delete("status");
        }

        window.history.replaceState(null, "", url);
      },
    },
  });

  function exportSelected() {
    const fields = [
      {
        id: "tourTitle",
        get: (row: Departure) => `${row.code} · ${row.tourTitle}`,
      },
      {
        id: "departureDate",
        get: (row: Departure) => formatDateOnly(row.departureDate),
      },
      {
        id: "capacity",
        get: (row: Departure) => `${row.remainingSeats}/${row.capacity}`,
      },
      { id: "priceVnd", get: (row: Departure) => String(row.priceVnd) },
      {
        id: "childPriceVnd",
        get: (row: Departure) => row.childPriceVnd?.toString() ?? "",
      },
      {
        id: "infantPriceVnd",
        get: (row: Departure) => row.infantPriceVnd?.toString() ?? "",
      },
      {
        id: "status",
        get: (row: Departure) => t(`departure.statuses.${row.status}`),
      },
      {
        id: "operationStatus",
        get: (row: Departure) =>
          row.operationStatus
            ? t(`departureOperations.statuses.${row.operationStatus}`)
            : "",
      },
    ].filter(
      ({ id }) =>
        ["priceVnd", "childPriceVnd", "infantPriceVnd"].includes(id) ||
        table.getColumn(id)?.getIsVisible(),
    );
    const exportLabels: Record<string, string> = {
      ...columnLabels,
      childPriceVnd: t("departure.childPriceVnd"),
      infantPriceVnd: t("departure.infantPriceVnd"),
    };

    downloadCsv("departures", [
      ["ID", ...fields.map(({ id }) => exportLabels[id])],
      ...selected.map((row) => [row.id, ...fields.map(({ get }) => get(row))]),
    ]);
    table.resetRowSelection();
  }

  function clearSelected(ids: string[]) {
    const changed = new Set(ids);

    rowSelection.onChange((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => !changed.has(id)),
      ),
    );
  }

  function confirmStatusChange(change: UpdateDepartureStatus) {
    updateStatus.mutate(change, {
      onSuccess: ({ updatedCount }, { ids }) => {
        clearSelected(ids);
        setStatusChange(undefined);
        toast.add({
          type: "success",
          title: t("departure.bulk.updated", { count: updatedCount }),
        });
      },
      onError: () =>
        toast.add({ type: "error", title: t("departure.bulk.failed") }),
    });
  }

  function confirmDeletion() {
    remove.mutate(
      deletion.map(({ id }) => id),
      {
        onSuccess: ({ deleted }, ids) => {
          clearSelected(ids);
          setDeletion([]);

          if (recordId && ids.includes(recordId)) {
            openRecord();
          }

          toast.add({
            type: "success",
            title: t("departure.deleted", { count: deleted }),
          });
        },
        onError: (error) =>
          toast.add({
            type: "error",
            title: t(
              error instanceof HttpError && error.status === 409
                ? "departure.bookingConflict"
                : "departure.deleteFailed",
            ),
          }),
      },
    );
  }

  return (
    <>
      <PageHeading
        title={t("nav.departures")}
        description={t("descriptions.departures")}
        action={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t("departure.add")}
            </Button>
          )
        }
      />
      {query.isError && !searching ? (
        <PageError
          status={
            query.error instanceof HttpError ? query.error.status : undefined
          }
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <div
          className="flex flex-1 flex-col gap-4 has-[[role=toolbar]]:pb-16"
          aria-busy={loading || query.isFetching}
        >
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => columnLabels[id] ?? id}
            filters={[
              {
                columnId: "status",
                title: t("departure.columns.status"),
                maxSelections: 1,
                options: DepartureStatusSchema.options.map((value) => ({
                  value,
                  label: t(`departure.statuses.${value}`),
                })),
              },
            ]}
            searchPlaceholder={t("filterSearch")}
            searchMaxLength={100}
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
              section: "departures",
              count: selected.length,
            })}
            onClear={() => table.resetRowSelection()}
          >
            {canEdit &&
              statusActions.map(({ status, icon: Icon }) => {
                const targets = selected.filter(
                  (row) =>
                    !row.tourDeleted &&
                    row.operationStatus !== "completed" &&
                    row.operationStatus !== "departed" &&
                    row.operationStatus !== "cancelled" &&
                    row.status !== status,
                );

                if (!targets.length) {
                  return null;
                }

                const label = t(`departure.bulk.${status}.label`);

                return (
                  <LabeledTooltip
                    key={status}
                    label={label}
                    portalContainer={container}
                  >
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8"
                      aria-label={label}
                      onClick={() =>
                        requestStatusChange({
                          status,
                          ids: targets.map(({ id }) => id),
                        })
                      }
                    >
                      <Icon />
                    </Button>
                  </LabeledTooltip>
                );
              })}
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
                label={t("departure.delete")}
                portalContainer={container}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 text-destructive"
                  aria-label={t("departure.delete")}
                  onClick={() => requestDelete(selected)}
                >
                  <Trash2 />
                </Button>
              </LabeledTooltip>
            )}
          </DataTableBulkActions>
        </div>
      )}
      {canEdit && statusChange && (
        <ConfirmDialog
          portalContainer={container}
          title={
            statusChange.ids.length === 1
              ? t(`departure.actions.${statusChange.status}`)
              : t(`departure.bulk.${statusChange.status}.label`)
          }
          description={t(`departure.bulk.${statusChange.status}.confirm`, {
            count: statusChange.ids.length,
          })}
          cancelLabel={common("cancel")}
          confirmLabel={t(`departure.statuses.${statusChange.status}`)}
          pending={updateStatus.isPending}
          onCancel={() => setStatusChange(undefined)}
          onConfirm={() => confirmStatusChange(statusChange)}
        />
      )}
      {canDelete && deletion.length > 0 && (
        <ConfirmDialog
          portalContainer={container}
          title={t("departure.delete")}
          description={t("departure.deleteDescription", {
            count: deletion.length,
            code: deletion[0].code,
          })}
          cancelLabel={common("cancel")}
          confirmLabel={t("departure.delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeletion([])}
          onConfirm={confirmDeletion}
        />
      )}
      {creating ? (
        <DepartureSheet
          reader={reader}
          locale={locale}
          canEdit={canEdit}
          onClose={() => setCreating(false)}
        />
      ) : (
        recordId && (
          <DepartureSheet
            key={recordId}
            id={recordId}
            reader={reader}
            locale={locale}
            canEdit={canEdit}
            onEdit={() => openRecord(recordId, "edit")}
            onCancelEdit={() => openRecord(recordId, "view")}
            onDelete={
              canDelete ? (record) => requestDelete([record]) : undefined
            }
            startEditing={params.get("mode") === "edit"}
            onClose={() => openRecord()}
          />
        )
      )}
    </>
  );
}
