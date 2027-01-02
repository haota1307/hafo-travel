"use client";

import { useState } from "react";
import type { SortingState } from "@tanstack/react-table";
import { useLocale, useTranslations } from "next-intl";
import { Power, PowerOff } from "lucide-react";

import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { normalizeSearch } from "@/features/dashboard/sections";
import { selectionExport } from "@/features/dashboard/selection-export";
import { HttpError } from "@/lib/http";

import { useGetRoles } from "../roles.queries";
import {
  ROLE_STATUS_UPDATE_LIMIT,
  RoleListSortSchema,
  type Role,
  type RoleStatus,
} from "../roles.schema";
import { getRoleName, isSystemRole } from "../roles-ui";
import type { RoleActionProps } from "./role-actions";
import { getRoleScope, useRolesColumns } from "./roles-columns";

const noRoles: Role[] = [];

const statusActions = [
  { status: "active", label: "enableSelected", icon: Power },
  { status: "disabled", label: "disableSelected", icon: PowerOff },
] as const;

export function RolesTable({
  actorId,
  allowed,
  onAction,
  onChangeStatus,
}: {
  actorId: string;
  onChangeStatus: (
    roles: Role[],
    status: RoleStatus,
    onUpdated: () => void,
  ) => void;
} & RoleActionProps) {
  const t = useTranslations("roles");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnSort] = sorting;
  const sort = columnSort
    ? RoleListSortSchema.parse({
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
        locale,
      })
    : undefined;
  const query = useGetRoles(actorId, sort);
  const rows = query.data ?? noRoles;
  const columns = useRolesColumns({ allowed, container, onAction });

  const table = useDataTable({
    data: rows,
    columns,
    getRowId: (role) => role.id,
    manualSorting: true,
    sorting: { state: sorting, onChange: setSorting },
    globalFilterFn: (row, _id, value) =>
      normalizeSearch(
        [
          getRoleName(row.original, t, locale),
          row.original.name,
          row.original.description,
          t(`statuses.${row.original.status}`),
          ...row.original.permissions,
        ].join(" "),
      ).includes(normalizeSearch(String(value))),
  });

  const labels: Record<string, string> = {
    name: t("fields.displayName"),
    code: t("fields.name"),
    scope: dashboard("fields.scope"),
    members: dashboard("fields.members"),
    status: dashboard("status"),
  };

  const selected = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);
  const editable = selected.filter((role) => !isSystemRole(role));

  function changeStatus(roles: Role[], status: RoleStatus) {
    if (roles.length > ROLE_STATUS_UPDATE_LIMIT) {
      toast.add({
        type: "error",
        title: t("statusLimit", { count: ROLE_STATUS_UPDATE_LIMIT }),
      });

      return;
    }

    onChangeStatus(roles, status, () => {
      table.setRowSelection((previous) => {
        const next = { ...previous };

        for (const role of roles) {
          delete next[role.id];
        }

        return next;
      });
    });
  }

  function exportSelected() {
    const csv = selectionExport(
      table,
      selected,
      labels,
      {
        name: (role) => getRoleName(role, t, locale),
        code: (role) => role.name,
        scope: (role) => getRoleScope(role.permissions, t),
        members: (role) => role.memberCount?.toString() ?? "",
        status: (role) => t(`statuses.${role.status}`),
      },
      (role) => role.id,
    );

    csv.download("roles");
  }

  if (query.isError) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  const empty = query.isLoading ? (
    <p role="status">{t("loading")}</p>
  ) : rows.length ? (
    dashboard("noResults")
  ) : (
    t("empty")
  );

  return (
    <div
      className="flex flex-1 flex-col gap-4 has-[[role=toolbar]]:pb-16"
      aria-busy={query.isFetching}
    >
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id] ?? labels.name}
        searchPlaceholder={dashboard("filterSearch")}
      />
      <DataTableGrid table={table} empty={empty} />
      <DataTablePagination table={table} container={container} />
      <DashboardBulkActions
        table={table}
        section="roles"
        count={selected.length}
      >
        {allowed.changeStatus &&
          statusActions.map(({ status, label, icon: Icon }) => {
            const targets = editable.filter((role) => role.status !== status);

            if (!targets.length) {
              return null;
            }

            return (
              <LabeledTooltip
                key={status}
                label={t(label)}
                portalContainer={container}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label={t(label)}
                  onClick={() => changeStatus(targets, status)}
                >
                  <Icon />
                </Button>
              </LabeledTooltip>
            );
          })}
        <ExportSelectedButton onClick={exportSelected} />
      </DashboardBulkActions>
    </div>
  );
}
