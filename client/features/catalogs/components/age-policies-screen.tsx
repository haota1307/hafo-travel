"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { PageError } from "@/components/shared/page-error";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { getApiErrorCode } from "@/lib/api-error";
import { HttpError } from "@/lib/http";
import type { CatalogReader } from "../destinations.queries";
import { useAgePolicies, useAgePolicyUsage } from "../age-policies.queries";
import { CatalogBulkActions } from "./catalog-bulk-actions";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import type { ManagedAgePolicy as AgePolicy } from "../age-policies.schema";
import { AgePolicySheet, AgePolicyStatus } from "./age-policy-sheet";

const emptyRows: AgePolicy[] = [];

type Action = "view" | "edit" | "delete";

export function AgePoliciesScreen({
  reader,
  permissions,
}: {
  reader: CatalogReader;
  permissions: string[];
}) {
  const t = useTranslations("agePolicies");
  const locale = useLocale();
  const catalogs = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "agePolicies");
  const { query, save, setDefault, remove, bulk, getDuplicateAges } =
    useAgePolicies(reader, access.canView);
  const rows = query.data ?? emptyRows;
  const { canView: canViewTours } = usePagePermissions("tours", permissions);
  const [usageId, setUsageId] = useState("");
  const usage = useAgePolicyUsage(reader, usageId, locale, canViewTours);
  const used = rows.find((item) => item.id === usageId);
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const [candidate, setCandidate] = useState<AgePolicy>();
  const [deleting, setDeleting] = useState<AgePolicy>();
  const selected = rows.find((item) => item.id === sheet?.id);
  const labels: Record<string, string> = {
    name: t("name"),
    childMinAge: t("childMinAge"),
    adultMinAge: t("adultMinAge"),
    isDefault: t("default"),
    usageCount: catalogs("usage"),
    status: dashboard("status"),
  };

  function act(action: Action, item: AgePolicy) {
    if (action === "delete") {
      setDeleting(item);

      return;
    }

    setSheet({ id: item.id, editing: action === "edit" });
  }

  const columns: ColumnDef<AgePolicy>[] = [
    createSelectionColumn<AgePolicy>(
      common("selectAll"),
      (item) => common("selectRow") + " · " + item.name,
    ),
    {
      accessorKey: "name",
      enableSorting: true,
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={labels.name}
        />
      ),
      cell: ({ row }) => (
        <button
          type="button"
          className="max-w-64 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
          onClick={() => act("view", row.original)}
        >
          {row.original.name}
        </button>
      ),
    },
    ...(["childMinAge", "adultMinAge"] as const).map<ColumnDef<AgePolicy>>(
      (field) => ({
        accessorKey: field,
        enableSorting: true,
        header: ({ column }) => (
          <DataTableColumnHeader
            container={container}
            column={column}
            title={labels[field]}
          />
        ),
      }),
    ),
    {
      accessorKey: "isDefault",
      header: labels.isDefault,
      meta: { className: "text-center" },
      cell: ({ row: { original: policy } }) => (
        <Checkbox
          className="mx-auto"
          aria-label={t("defaultLabel", { name: policy.name })}
          checked={policy.isDefault}
          disabled={
            !access.canEdit ||
            !policy.active ||
            policy.isDefault ||
            setDefault.isPending
          }
          onCheckedChange={(checked) => {
            if (checked) {
              setCandidate(policy);
            }
          }}
        />
      ),
    },
    {
      accessorKey: "usageCount",
      header: labels.usageCount,
      meta: { className: "text-center" },
      cell: ({ row }) => (
        <button
          type="button"
          className="min-h-9 min-w-9 font-medium tabular-nums hover:text-table-action focus-visible:text-table-action"
          aria-label={catalogs("usageLabel", {
            name: row.original.name,
            count: row.original.usageCount,
          })}
          onClick={() => setUsageId(row.original.id)}
        >
          {row.original.usageCount}
        </button>
      ),
    },
    {
      id: "status",
      accessorFn: (item) => (item.active ? "active" : "inactive"),
      header: labels.status,
      filterFn: (row, id, values: string[]) =>
        values.includes(row.getValue(id)),
      cell: ({ row }) => <AgePolicyStatus active={row.original.active} />,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<Action>
          container={container}
          label={t("actions", { name: row.original.name })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(access.canEdit
              ? [{ id: "edit" as const, label: t("edit") }]
              : []),
            ...(access.canDelete && !row.original.isDefault
              ? [
                  {
                    id: "delete" as const,
                    label: t("delete"),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          onAction={(action) => act(action, row.original)}
        />
      ),
    },
  ];
  const table = useDataTable({
    columns,
    data: rows,
    getRowId: (item) => item.id,
    globalFilterFn: (row, _id, value) =>
      normalizeSearch(row.original.name).includes(
        normalizeSearch(String(value)),
      ),
  });

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="agePolicies"
        addLabel={t("add")}
        onCreate={
          access.canCreate ? () => setSheet({ editing: true }) : undefined
        }
      />
      {query.isError && !query.data ? (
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
          <DataTableToolbar
            table={table}
            container={container}
            label={(id) => labels[id]}
            searchPlaceholder={t("search")}
            filters={[
              {
                columnId: "status",
                title: labels.status,
                options: [
                  { value: "active", label: t("active") },
                  { value: "inactive", label: t("inactive") },
                ],
              },
            ]}
          />
          <DataTableGrid
            table={table}
            empty={
              query.isLoading ? (
                <p role="status">{t("loading")}</p>
              ) : rows.length ? (
                dashboard("noResults")
              ) : (
                t("empty")
              )
            }
          />
          <DataTablePagination table={table} container={container} />
          <CatalogBulkActions
            table={table}
            labels={labels}
            catalog="agePolicies"
            access={access}
            bulk={bulk}
            getDuplicateAges={getDuplicateAges}
          />
        </>
      )}
      {used && (
        <CatalogUsageSheet
          name={used.name}
          query={usage}
          href={
            canViewTours
              ? (item) =>
                  `/dashboard/tours/${item.id}?mode=view&language=${item.locale ?? locale}`
              : undefined
          }
          onClose={() => setUsageId("")}
        />
      )}
      {sheet && (sheet.id ? selected : access.canCreate) && (
        <AgePolicySheet
          key={String(sheet.editing)}
          policy={selected}
          editing={sheet.editing && (!selected || access.canEdit)}
          pending={save.isPending}
          onClose={() => setSheet(undefined)}
          onEdit={
            access.canEdit
              ? (editing) => setSheet({ ...sheet, editing })
              : undefined
          }
          onDelete={
            access.canDelete && selected && !selected.isDefault
              ? () => setDeleting(selected)
              : undefined
          }
          onSave={async (values, confirmDuplicateAges) => {
            await save.mutateAsync({
              id: sheet.id,
              values,
              confirmDuplicateAges,
            });

            setSheet(undefined);
            toast.add({ type: "success", title: t("saved") });
          }}
        />
      )}
      {candidate && access.canEdit && (
        <ConfirmDialog
          portalContainer={container}
          title={t("setDefault")}
          description={t("defaultDescription", { name: candidate.name })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t("setDefault")}
          pending={setDefault.isPending}
          onCancel={() => setCandidate(undefined)}
          onConfirm={() =>
            setDefault.mutate(candidate.id, {
              onSuccess: () => {
                toast.add({ type: "success", title: t("defaultChanged") });
              },
              onError: (error) => {
                toast.add({
                  type: "error",
                  title: t(
                    getApiErrorCode(error) === "AGE_POLICY_INACTIVE"
                      ? "inactiveDefault"
                      : "failed",
                  ),
                });
              },
              onSettled: () => setCandidate(undefined),
            })
          }
        />
      )}
      {deleting && access.canDelete && (
        <ConfirmDialog
          portalContainer={container}
          title={t("delete")}
          description={t("deleteDescription", { name: deleting.name })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t("delete")}
          confirmVariant="destructive"
          pending={remove.isPending}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                setDeleting(undefined);
                setSheet(undefined);
                toast.add({ type: "success", title: t("deleted") });
              },
              onError: (error) => {
                const code = getApiErrorCode(error);

                setDeleting(undefined);
                toast.add({
                  type: "error",
                  title: t(
                    code === "AGE_POLICY_DEFAULT_REQUIRED"
                      ? "defaultRequired"
                      : code === "AGE_POLICY_IN_USE"
                        ? "inUse"
                        : "failed",
                  ),
                });
              },
            })
          }
        />
      )}
    </div>
  );
}
