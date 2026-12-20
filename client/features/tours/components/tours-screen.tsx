"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { Download, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { IntegerInput } from "@/components/shared/integer-input";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { useRouter } from "@/i18n/navigation";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { downloadCsv } from "@/lib/download-csv";
import { HttpError } from "@/lib/http";
import {
  useCreateTour,
  useDeleteTours,
  useTours,
  type TourReader,
} from "../tours.queries";
import {
  CreateTourSchema,
  TOUR_BULK_DELETE_LIMIT,
  TourListSortSchema,
  TourStatusSchema,
  type CreateTourInput,
  type TourLocale,
  type TourSummary,
} from "../tours.schema";
import {
  getTourVersionStatus,
  useTourColumns,
  type TourRowAction,
} from "./tour-columns";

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
  const locale = useLocale() as TourLocale;
  const params = useSearchParams();
  const router = useRouter();
  const { container } = useDashboardLayout();
  const { search, debouncedSearch, setSearch } = useDebounceSearch();
  const [create, setCreate] = useState(false);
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
        get: (tour: TourSummary) => tour.durationDays?.toString() ?? "",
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
        <CreateTourSheet reader={reader} onClose={() => setCreate(false)} />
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

function CreateTourSheet({
  reader,
  onClose,
}: {
  reader: TourReader;
  onClose: () => void;
}) {
  const t = useTranslations("tourManagement");
  const dashboard = useTranslations("dashboard");
  const create = useCreateTour(reader);
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<CreateTourInput>({
    resolver: zodResolver(CreateTourSchema),
    defaultValues: { title: "", locationLabel: "", durationDays: Number.NaN },
  });

  const fields = ["title", "locationLabel", "durationDays"] as const;

  function discard() {
    create.discardKey();
    onClose();
  }

  return (
    <DashboardSheet pending={create.isPending} onClose={discard}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle>{t("create")}</SheetTitle>
        <SheetDescription>{t("createDescription")}</SheetDescription>
      </SheetHeader>
      <form
        noValidate
        className="grid gap-4 px-5 pb-5"
        onSubmit={handleSubmit((values) =>
          create.mutate(values, {
            onSuccess: () => {
              toast.add({ type: "success", title: t("draftSaved") });
              onClose();
            },
            onError: (error) =>
              toast.add({
                type: "error",
                title: t(
                  isCreateInProgress(error) ? "createPending" : "createFailed",
                ),
              }),
          }),
        )}
      >
        {fields.map((name) => {
          const id = `create-tour-${name}`;
          const invalid = Boolean(errors[name]);
          const inputProps = {
            id,
            required: true,
            disabled: create.isPending,
            "aria-invalid": invalid,
            "aria-describedby": invalid ? `${id}-error` : undefined,
          };

          return (
            <Field key={name} data-invalid={invalid}>
              <FieldLabel htmlFor={id}>
                {t(name)}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              {name === "durationDays" ? (
                <Controller
                  name={name}
                  control={control}
                  render={({ field: { onChange, ...field } }) => (
                    <IntegerInput
                      {...inputProps}
                      {...field}
                      onValueChange={(value) => onChange(value ?? Number.NaN)}
                    />
                  )}
                />
              ) : (
                <Input {...inputProps} {...register(name)} maxLength={256} />
              )}
              {invalid && (
                <FieldError id={`${id}-error`}>
                  {t(name === "durationDays" ? "fieldInvalid" : "required")}
                </FieldError>
              )}
            </Field>
          );
        })}
        <div className="flex justify-end gap-2 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={create.isPending}
            onClick={discard}
          >
            {dashboard("cancel")}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {t("create")}
          </Button>
        </div>
      </form>
    </DashboardSheet>
  );
}
