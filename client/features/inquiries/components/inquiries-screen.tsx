"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { PageError } from "@/components/shared/page-error";
import { PageHeading } from "@/components/shared/page-heading";
import { Button } from "@/components/ui/button";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { getRetreats } from "@/features/public-site/data/retreats";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { HttpError } from "@/lib/http";
import {
  useDeleteInquiries,
  useGetInquiries,
  useGetInquiryOwners,
  type InquiryReader,
} from "../inquiries.queries";
import {
  InquiryStatusSchema,
  type Inquiry,
  type InquiryListParams,
} from "../inquiries.schema";
import { InquiryBulkActions } from "./inquiry-bulk-actions";
import { useInquiryColumns } from "./inquiry-columns";
import { CreateInquirySheet, InquiryDetailSheet } from "./inquiry-sheet";

const emptyRows: Inquiry[] = [];
const unassignedValue = "__unassigned__";
const maxOwnerFilters = 100;
const filterIds = ["status", "ownerName"];
const sortFields = [
  "name",
  "retreatSlug",
  "ownerName",
  "createdAt",
  "status",
] as const;

export function InquiriesScreen({
  reader,
  permissions,
}: {
  reader: InquiryReader;
  permissions: string[];
}) {
  const t = useTranslations("dashboard");
  const canRead = permissions.includes("inquiry.get_all");

  return (
    <>
      {!canRead ? (
        <>
          <PageHeading
            title={t("nav.inquiries")}
            description={t("descriptions.inquiries")}
          />
          <PageError status={403} />
        </>
      ) : (
        <InquiriesWorkspace
          reader={reader}
          canCreate={permissions.includes("inquiry.create")}
          canEdit={permissions.includes("inquiry.update")}
          canDelete={permissions.includes("inquiry.delete")}
        />
      )}
    </>
  );
}

function InquiriesWorkspace({
  reader,
  canCreate,
  canEdit,
  canDelete,
}: {
  reader: InquiryReader;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const publicT = useTranslations("publicSite");
  const params = useSearchParams();
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [create, setCreate] = useState(false);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [columnSort] = sorting;
  const [deletion, setDeletion] = useState<Pick<Inquiry, "id" | "name">[]>([]);
  const remove = useDeleteInquiries(reader);
  const recordId = params.get("record") || "";
  const queueParam = params.get("queue");
  const queue =
    queueParam === "unassigned" || queueParam === "follow-up"
      ? queueParam
      : undefined;
  const statusFilter = params.getAll("status");
  const status = InquiryStatusSchema.options.filter((value) =>
    statusFilter.includes(value),
  );
  const owner = [...new Set(params.getAll("owner"))]
    .filter((id) => id && id.length <= 128 && !id.includes(","))
    .slice(0, maxOwnerFilters);
  const validSort = sortFields.find((field) => field === columnSort?.id);
  const searching = search.trim() !== debouncedSearch;
  const listParams: InquiryListParams = {
    page: pagination.pageIndex + 1,
    limit: pagination.pageSize,
    search: debouncedSearch,
    status,
    owner,
    queue,
    sortBy: validSort,
    sortOrder: validSort ? (columnSort.desc ? "desc" : "asc") : undefined,
  };
  const query = useGetInquiries(reader, listParams, !searching);
  const ownersQuery = useGetInquiryOwners(reader);
  const rows = searching ? emptyRows : (query.data?.items ?? emptyRows);
  const loading = searching || query.isPending;
  const selection = usePagedRowSelection(
    rows,
    (row) => row.id,
    JSON.stringify([search.trim(), status, owner.toSorted(), queue]),
  );
  const retreatLabels = useMemo(
    () =>
      new Map(
        getRetreats(publicT).map(({ slug, title }) => [slug, title.join(" ")]),
      ),
    [publicT],
  );
  const ownerOptions =
    ownersQuery.data?.map(({ userId, name }) => ({
      value: userId,
      label: name,
    })) ?? [];

  const openRecord = useCallback(
    (id: string, mode: "view" | "edit" = "view") => {
      const url = new URL(window.location.href);
      url.searchParams.set("record", id);

      if (mode === "edit") {
        url.searchParams.set("mode", "edit");
      } else {
        url.searchParams.delete("mode");
      }

      window.history.replaceState(null, "", url);
    },
    [],
  );

  const columns = useInquiryColumns({
    container,
    openRecord,
    canEdit,
    canDelete,
    onDelete: setDeletion,
    retreatLabels,
  });
  const columnFilters: ColumnFiltersState = [
    { id: "status", value: status },
    { id: "ownerName", value: owner },
  ].filter((filter) => filter.value.length);
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (row) => row.id,
    rowSelection: selection.rowSelection,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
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
        const next =
          typeof update === "function" ? update(columnFilters) : update;
        const url = new URL(window.location.href);

        for (const id of filterIds) {
          const key = id === "ownerName" ? "owner" : id;
          const filter = next.find((item) => item.id === id);
          url.searchParams.delete(key);

          for (const value of (filter?.value as string[] | undefined) ?? []) {
            url.searchParams.append(key, value);
          }
        }

        window.history.replaceState(null, "", url);
      },
    },
  });

  function closeDetail() {
    const url = new URL(window.location.href);
    url.searchParams.delete("record");
    url.searchParams.delete("mode");
    window.history.replaceState(null, "", url);
  }

  function removeQueue() {
    const url = new URL(window.location.href);
    url.searchParams.delete("queue");
    window.history.replaceState(null, "", url);
    table.setPageIndex(0);
  }

  const facets = query.isSuccess && !searching ? query.data : undefined;
  const ownerLabels = new Map([[unassignedValue, t("unassigned")]]);

  for (const { value, label } of ownerOptions) {
    ownerLabels.set(value, label);
  }

  for (const { userId, name } of facets?.ownerCounts ?? []) {
    if (!ownerLabels.has(userId)) {
      ownerLabels.set(userId, name || userId);
    }
  }

  for (const id of owner) {
    if (!ownerLabels.has(id)) {
      ownerLabels.set(id, id);
    }
  }

  const columnLabels: Record<string, string> = {
    name: t("primary.inquiries"),
    email: t("fields.email"),
    phoneNumber: t("fields.phoneNumber"),
    retreatSlug: t("fields.tour"),
    ownerName: t("fields.owner"),
    createdAt: t("fields.date"),
    status: t("status"),
  };

  return (
    <>
      <PageHeading
        title={t("nav.inquiries")}
        description={t("descriptions.inquiries")}
        action={
          canCreate && (
            <Button onClick={() => setCreate(true)}>
              <Plus />
              {t("addInquiry")}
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
                title: t("status"),
                counts: new Map(
                  facets?.statusCounts.map(({ status, count }) => [
                    status,
                    count,
                  ]),
                ),
                options: InquiryStatusSchema.options.map((value) => ({
                  value,
                  label: t(`statuses.${value}`),
                })),
              },
              {
                columnId: "ownerName",
                title: t("fields.owner"),
                counts: new Map(
                  facets?.ownerCounts.map(({ userId, count }) => [
                    userId,
                    count,
                  ]),
                ),
                maxSelections: maxOwnerFilters,
                options: [...ownerLabels].map(([value, label]) => ({
                  value,
                  label,
                })),
              },
            ]}
            searchPlaceholder={t("filterSearch")}
            searchMaxLength={100}
          >
            {queue && (
              <Button variant="secondary" size="sm" onClick={removeQueue}>
                {t(queue === "follow-up" ? "followUps" : "unassigned")}
                <X />
              </Button>
            )}
          </DataTableToolbar>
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
          <InquiryBulkActions
            table={table}
            selected={selection.selected}
            canDelete={canDelete}
            onDelete={setDeletion}
            openRecord={openRecord}
            reader={reader}
            canEdit={canEdit}
            ownerOptions={ownerOptions}
            retreatLabels={retreatLabels}
          />
        </div>
      )}
      {recordId && (
        <InquiryDetailSheet
          key={recordId}
          id={recordId}
          reader={reader}
          canEdit={canEdit}
          retreatLabels={retreatLabels}
          canDelete={canDelete}
          editing={canEdit && params.get("mode") === "edit"}
          onEdit={() => openRecord(recordId, "edit")}
          deleting={remove.isPending}
          onDelete={(name) => setDeletion([{ id: recordId, name }])}
          onClose={closeDetail}
        />
      )}
      {canDelete && deletion.length > 0 && (
        <ConfirmDialog
          portalContainer={container}
          title={t("inquiry.delete")}
          description={t("inquiry.deleteDescription", {
            count: deletion.length,
          })}
          cancelLabel={common("cancel")}
          confirmLabel={t("inquiry.delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeletion([])}
          onConfirm={() =>
            remove.mutate(
              deletion.map((row) => row.id),
              {
                onSuccess: (removed) => {
                  selection.rowSelection.onChange((current) =>
                    Object.fromEntries(
                      Object.entries(current).filter(
                        ([id]) => !removed.has(id),
                      ),
                    ),
                  );

                  if (removed.has(recordId)) {
                    closeDetail();
                  }
                  if (
                    rows.length &&
                    rows.every((row) => removed.has(row.id)) &&
                    pagination.pageIndex > 0
                  ) {
                    table.setPageIndex(0);
                  }

                  const remaining = deletion.filter(
                    (row) => !removed.has(row.id),
                  );
                  setDeletion(remaining);

                  if (remaining.length) {
                    toast.add({
                      type: "error",
                      title: t("inquiry.deleteRemaining", {
                        count: remaining.length,
                      }),
                    });
                  } else {
                    toast.add({ type: "success", title: t("inquiry.deleted") });
                  }
                },
              },
            )
          }
        />
      )}
      {create && canCreate && (
        <CreateInquirySheet
          reader={reader}
          retreatLabels={retreatLabels}
          onClose={() => setCreate(false)}
        />
      )}
    </>
  );
}
