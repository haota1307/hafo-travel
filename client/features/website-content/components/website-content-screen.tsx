"use client";

import { useState } from "react";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { Download, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import {
  SheetDraft,
  DashboardSheet,
} from "@/features/dashboard/components/dashboard-sheet";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { useRouter } from "@/i18n/navigation";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { downloadCsv } from "@/lib/download-csv";
import { HttpError } from "@/lib/http";

import {
  useAssignWebsiteContent,
  useCreateWebsiteContent,
  useSetWebsiteContentDeleted,
  useWebsiteContentList,
  useWebsiteContentOwners,
  type ContentReader,
} from "../website-content.queries";
import {
  ContentLocaleSchema,
  ContentSortSchema,
  ContentStatusSchema,
  type ContentStatus,
  type ContentSummary,
} from "../website-content.schema";
import {
  getContentVersionStatus,
  useContentColumns,
  type ContentRowAction,
} from "./website-content-columns";

const emptyPages: ContentSummary[] = [];

const unassigned = "unassigned";

export function WebsiteContentScreen({
  reader,
  permissions,
}: {
  reader: ContentReader;
  permissions: string[];
}) {
  const t = useTranslations("websiteContent");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const locale = ContentLocaleSchema.parse(useLocale());
  const router = useRouter();
  const { container } = useDashboardLayout();
  const { search, debouncedSearch, setSearch } = useDebounceSearch();
  const [createTitle, setCreateTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [ownerId, setOwnerId] = useState(unassigned);
  const [targetOwner, setTargetOwner] = useState<ContentSummary>();
  const [target, setTarget] = useState<ContentSummary>();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [showTrash, setShowTrash] = useState(false);
  const access = usePagePermissions("content", permissions);
  const canRead = access.canView;
  const canEdit = access.can("website-content.update");
  const canDelete = access.can("website-content.archive");
  const searching = search.trim() !== debouncedSearch;
  const [sort] = sorting;
  const params = {
    locale,
    page: pagination.pageIndex + 1,
    limit: pagination.pageSize,
    archived: showTrash,
    search: debouncedSearch,
    viStatus: filters.find(({ id }) => id === "vi")?.value as
      ContentStatus[] | undefined,
    enStatus: filters.find(({ id }) => id === "en")?.value as
      ContentStatus[] | undefined,
    ownerId: filters.find(({ id }) => id === "ownerName")?.value as
      string[] | undefined,
    ...(sort &&
      ContentSortSchema.parse({
        sortBy: sort.id,
        sortOrder: sort.desc ? "desc" : "asc",
      })),
  };
  const pages = useWebsiteContentList(reader, params, canRead && !searching);
  const owners = useWebsiteContentOwners(reader, canRead);
  const create = useCreateWebsiteContent(reader);
  const assign = useAssignWebsiteContent();
  const setDeleted = useSetWebsiteContentDeleted();
  const rows = searching ? emptyPages : (pages.data?.items ?? emptyPages);
  const { selected, rowSelection } = usePagedRowSelection(
    rows,
    (page) => page.id,
    JSON.stringify([locale, search, showTrash, filters]),
  );
  const columns = useContentColumns({
    container,
    canEdit,
    canDelete,
    onAction,
  });
  const columnLabels: Record<string, string> = {
    title: t("title"),
    path: dashboard("fields.path"),
    ownerName: dashboard("fields.owner"),
    vi: "VI",
    en: "EN",
  };
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (page) => page.id,
    rowSelection,
    rowCount: searching ? undefined : pages.data?.total,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    pagination: { state: pagination, onChange: setPagination },
    sorting: {
      state: sorting,
      onChange: (update) => {
        setSorting(update);
        setPagination((previous) => ({ ...previous, pageIndex: 0 }));
      },
    },
    globalFilter: { state: search, onChange: setSearch },
    columnFilters: { state: filters, onChange: setFilters },
  });

  function showError() {
    toast.add({ type: "error", title: t("failed") });
  }

  function onAction(action: ContentRowAction, page: ContentSummary) {
    if (action === "delete" || action === "restore") {
      setTarget(page);

      return;
    }

    if (action === "owner") {
      setOwnerId(page.ownerId ?? unassigned);
      setTargetOwner(page);

      return;
    }

    const language = page.locales.some(
      (entry) => entry.locale === locale && entry.version,
    )
      ? locale
      : "vi";

    router.push({
      pathname: `/dashboard/content/${page.id}`,
      query: { language, ...(action === "view" ? { mode: "view" } : {}) },
    });
  }

  function exportSelected() {
    const fields = [
      { id: "title", value: (page: ContentSummary) => page.title },
      { id: "path", value: (page: ContentSummary) => page.path },
      {
        id: "ownerName",
        value: (page: ContentSummary) => page.ownerName ?? "",
      },
      ...(["vi", "en"] as const).map((language) => ({
        id: language,
        value: (page: ContentSummary) =>
          t(getContentVersionStatus(page, language)),
      })),
    ].filter(({ id }) => table.getColumn(id)?.getIsVisible());

    downloadCsv("website-content", [
      ["ID", ...fields.map(({ id }) => columnLabels[id])],
      ...selected.map((page) => [
        page.id,
        ...fields.map(({ value }) => value(page)),
      ]),
    ]);
    table.resetRowSelection();
  }

  if (!canRead) {
    return <PageError status={403} />;
  }

  const loading = searching || pages.isPending;
  const ownerOptions = [
    { value: unassigned, label: dashboard("unassigned") },
    ...(owners.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];
  const currentOwner = targetOwner?.ownerId;
  const assignOptions =
    currentOwner && !ownerOptions.some(({ value }) => value === currentOwner)
      ? [
          ...ownerOptions,
          { value: currentOwner, label: targetOwner.ownerName ?? currentOwner },
        ]
      : ownerOptions;
  const statusOptions = ContentStatusSchema.options.map((value) => ({
    value,
    label: t(value),
  }));

  return (
    <>
      <PageHeading
        title={dashboard("nav.content")}
        description={dashboard("descriptions.content")}
        action={
          access.canCreate && (
            <Button
              onClick={() => {
                setCreateTitle("");
                setCreating(true);
              }}
            >
              <Plus /> {t("create")}
            </Button>
          )
        }
      />
      {pages.isError && !searching ? (
        <PageError
          status={
            pages.error instanceof HttpError ? pages.error.status : undefined
          }
          onRetry={() => pages.refetch()}
          retrying={pages.isFetching}
        />
      ) : (
        <div
          className="flex flex-1 flex-col gap-4 has-[[role=toolbar]]:pb-16"
          aria-busy={loading || pages.isFetching}
        >
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => columnLabels[id] ?? id}
            searchPlaceholder={dashboard("filterSearch")}
            searchMaxLength={100}
            actions={
              <Button
                size="sm"
                variant={showTrash ? "secondary" : "outline"}
                aria-pressed={showTrash}
                className="h-8 gap-1.5 rounded-md px-2.5 text-sm shadow-xs"
                onClick={() => {
                  setShowTrash((previous) => !previous);
                  setPagination((previous) => ({ ...previous, pageIndex: 0 }));
                }}
              >
                <Trash2 className="size-4" />
                {t("trash")}
              </Button>
            }
            filters={[
              { columnId: "vi", title: t("viStatus"), options: statusOptions },
              { columnId: "en", title: t("enStatus"), options: statusOptions },
              {
                columnId: "ownerName",
                title: dashboard("fields.owner"),
                options: ownerOptions,
              },
            ]}
          />
          <DataTableGrid
            table={table}
            empty={
              loading ? (
                <p role="status">{common("loading")}</p>
              ) : (
                dashboard("noResults")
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
            entity={dashboard("bulkEntity", {
              section: "content",
              count: selected.length,
            })}
            onClear={() => table.resetRowSelection()}
          >
            <Button
              variant="outline"
              size="icon"
              aria-label={dashboard("exportSelected")}
              onClick={exportSelected}
            >
              <Download />
            </Button>
          </DataTableBulkActions>
        </div>
      )}
      {creating && (
        <DashboardSheet
          pending={create.isPending}
          onClose={() => {
            create.discardKey();
            setCreating(false);
          }}
        >
          <SheetHeader>
            <SheetTitle>{t("create")}</SheetTitle>
            <SheetDescription>{t("createDescription")}</SheetDescription>
          </SheetHeader>
          <form
            className="grid gap-4 px-5 pb-5"
            onSubmit={(event) => {
              event.preventDefault();
              const title = String(
                new FormData(event.currentTarget).get("title") ?? "",
              ).trim();

              if (title && !create.isPending) {
                create.mutate(title, {
                  onSuccess: (detail) => {
                    setCreating(false);
                    router.push({
                      pathname: `/dashboard/content/${detail.summary.id}`,
                      query: { language: "vi" },
                    });
                  },
                  onError: (error) =>
                    toast.add({
                      type: "error",
                      title: t(
                        isCreateInProgress(error) ? "createPending" : "failed",
                      ),
                    }),
                });
              }
            }}
          >
            <SheetDraft dirty={Boolean(createTitle)} />
            <Field>
              <FieldLabel htmlFor="content-title">
                {t("titleVi")}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <Input
                id="content-title"
                value={createTitle}
                onChange={(event) => setCreateTitle(event.target.value)}
                name="title"
                required
                maxLength={240}
                readOnly={create.isPending}
              />
            </Field>
            <Button
              type="submit"
              className="justify-self-end"
              disabled={create.isPending}
            >
              {t("create")}
            </Button>
          </form>
        </DashboardSheet>
      )}
      {targetOwner && (
        <DashboardSheet
          onClose={() => !assign.isPending && setTargetOwner(undefined)}
        >
          <SheetHeader>
            <SheetTitle>{t("assign")}</SheetTitle>
            <SheetDescription>{targetOwner.title}</SheetDescription>
          </SheetHeader>
          <form
            className="grid gap-4 px-5 pb-5"
            onSubmit={(event) => {
              event.preventDefault();
              assign.mutate(
                {
                  id: targetOwner.id,
                  ownerId: ownerId === unassigned ? null : ownerId,
                },
                {
                  onSuccess: () => setTargetOwner(undefined),
                  onError: showError,
                },
              );
            }}
          >
            <SheetDraft
              dirty={ownerId !== (targetOwner.ownerId ?? unassigned)}
            />
            <FormCombobox
              name="owner"
              label={dashboard("fields.owner")}
              selection={{ value: ownerId, onChange: setOwnerId }}
              options={assignOptions}
            />
            <Button
              type="submit"
              className="justify-self-end"
              disabled={assign.isPending}
            >
              {dashboard("save")}
            </Button>
          </form>
        </DashboardSheet>
      )}
      {target && (
        <ConfirmDialog
          portalContainer={container}
          title={t(target.archived ? "restore" : "delete")}
          subject={target.title}
          description={t(
            target.archived ? "restoreDescription" : "deleteDescription",
          )}
          cancelLabel={common("cancel")}
          confirmLabel={t(target.archived ? "restore" : "delete")}
          confirmVariant={target.archived ? "default" : "destructive"}
          pending={setDeleted.isPending}
          onCancel={() => setTarget(undefined)}
          onConfirm={() =>
            setDeleted.mutate(target, {
              onSuccess: (_data, page) => {
                setTarget(undefined);
                toast.add({
                  type: "success",
                  title: t(page.archived ? "restored" : "deleted"),
                });
              },
              onError: showError,
            })
          }
        />
      )}
    </>
  );
}
