"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { getApiErrorCode } from "@/lib/api-error";
import type { CatalogReader } from "../destinations.queries";
import { useAgePolicies, useAgePolicyUsage } from "../age-policies.queries";
import { useCatalogSheet } from "../use-catalog-sheet";
import { CatalogTable } from "./catalog-table";
import { CatalogHeading } from "./catalog-heading";
import { CatalogUsageSheet } from "./catalog-usage-sheet";
import type { ManagedAgePolicy as AgePolicy } from "../age-policies.schema";
import { AgePolicySheet, AgePolicyStatus } from "./age-policy-sheet";

const emptyRows: AgePolicy[] = [];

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
  const { container } = useDashboardLayout();
  const access = usePagePermissions("catalogs", permissions, "agePolicies");
  const { query, save, setDefault, remove, bulk, getDuplicateAges } =
    useAgePolicies(reader, access.canView);
  const rows = query.data ?? emptyRows;
  const { canView: canViewTours } = usePagePermissions("tours", permissions);
  const [usageId, setUsageId] = useState("");
  const usage = useAgePolicyUsage(reader, usageId, locale, canViewTours);
  const used = rows.find((item) => item.id === usageId);
  const [candidate, setCandidate] = useState<AgePolicy>();
  const {
    sheet,
    selected,
    deleting,
    act,
    create,
    setEditing,
    close,
    cancelDelete,
  } = useCatalogSheet(rows);

  function canDelete(item: AgePolicy) {
    return access.canDelete && !item.isDefault;
  }

  const labels: Record<string, string> = {
    name: t("name"),
    childMinAge: t("childMinAge"),
    adultMinAge: t("adultMinAge"),
    isDefault: t("default"),
    usageCount: catalogs("usage"),
    status: dashboard("status"),
  };

  const fields: ColumnDef<AgePolicy>[] = [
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
  ];

  return (
    <div
      className="space-y-6 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <CatalogHeading
        catalog="agePolicies"
        addLabel={t("add")}
        onCreate={access.canCreate ? create : undefined}
      />
      <CatalogTable
        catalog="agePolicies"
        query={query}
        rows={rows}
        labels={labels}
        fields={fields}
        access={access}
        bulk={bulk}
        getDuplicateAges={getDuplicateAges}
        getName={(item) => item.name}
        getSearchText={(item) => item.name}
        Status={AgePolicyStatus}
        act={act}
        onUsage={setUsageId}
        canDelete={canDelete}
      />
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
          onClose={close}
          onEdit={access.canEdit ? setEditing : undefined}
          onDelete={
            selected && canDelete(selected)
              ? () => act("delete", selected)
              : undefined
          }
          onSave={async (values, confirmDuplicateAges) => {
            await save.mutateAsync({
              id: sheet.id,
              values,
              confirmDuplicateAges,
            });

            close();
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
          onCancel={cancelDelete}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                cancelDelete();
                close();
                toast.add({ type: "success", title: t("deleted") });
              },
              onError: (error) => {
                const code = getApiErrorCode(error);

                cancelDelete();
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
