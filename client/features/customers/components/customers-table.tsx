"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { useLocale, useTranslations } from "next-intl";

import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import {
  UserActionsMenu,
  type UserActionProps,
} from "@/features/users/components/user-row-actions";
import { UserStatusSchema } from "@/features/users/users.schema";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { usePagedRowSelection } from "@/components/shared/data-table/use-paged-row-selection";
import { PageError } from "@/components/shared/page-error";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { dashboardPath } from "@/features/dashboard/sections";
import { UserStatusBadge } from "@/features/users/components/user-status-badge";
import { getUserName, isAccountReadDenied } from "@/features/users/users-ui";
import { useDebounceSearch } from "@/hooks/use-debounce-search";
import { Link } from "@/i18n/navigation";
import { fullNameMaxLength } from "@/lib/full-name";
import { HttpError } from "@/lib/http";

import { useGetCustomers } from "../customers.queries";
import type { CustomerAccount } from "../customers.schema";

import { formatDateTime } from "@/lib/format-date-time";
import { CustomerBulkActions } from "./customer-bulk-actions";

const emptyRows: CustomerAccount[] = [];

export function CustomersTable({
  actorId,
  roleId,
  canViewSupportStaff,
  access,
  onAction,
  resendingInvitation,
}: UserActionProps & { roleId: string; canViewSupportStaff: boolean }) {
  const t = useTranslations("customers");
  const users = useTranslations("users");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const common = useTranslations("template");
  const { container } = useDashboardLayout();
  const { search, setSearch, debouncedSearch } = useDebounceSearch();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const params = useSearchParams();
  const selectedStatuses = new Set(params.getAll("status"));
  const statuses = UserStatusSchema.options.filter((status) =>
    selectedStatuses.has(status),
  );
  const columnFilters: ColumnFiltersState = statuses.length
    ? [{ id: "status", value: statuses }]
    : [];
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [columnSort] = sorting;
  const searching = search.trim() !== debouncedSearch;
  const query = useGetCustomers(
    actorId,
    roleId,
    {
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      search: debouncedSearch,
      statuses,
      sort: columnSort && {
        sortBy: columnSort.id,
        sortOrder: columnSort.desc ? "desc" : "asc",
        locale,
      },
    },
    !searching,
  );
  const loading = searching || query.isPending;
  const data = loading ? emptyRows : (query.data?.customers ?? emptyRows);
  const selection = usePagedRowSelection(
    data,
    (row) => row.userId,
    JSON.stringify([search.trim(), statuses.toSorted()]),
  );
  const columns = useMemo<ColumnDef<CustomerAccount>[]>(
    () => [
      createSelectionColumn<CustomerAccount>(
        common("selectAll"),
        (row) => common("selectRow") + " · " + getUserName(row),
      ),
      {
        id: "name",
        accessorFn: getUserName,
        enableSorting: true,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={users("fields.fullName")}
          />
        ),
        enableHiding: false,
        cell: ({ row, getValue }) => (
          <button
            type="button"
            className="block max-w-80 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => onAction("viewDetails", row.original)}
          >
            {String(getValue())}
          </button>
        ),
      },
      {
        accessorKey: "email",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={users("fields.email")}
          />
        ),
      },
      {
        accessorKey: "phoneNumber",
        enableSorting: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={users("fields.phoneNumber")}
          />
        ),
        cell: ({ row }) => row.original.phoneNumber || "—",
      },
      {
        id: "supportStaff",
        accessorKey: "supportStaffId",
        enableSorting: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={users("fields.supportStaff")}
          />
        ),
        cell: ({ row: { original } }) => {
          const { supportStaff, supportStaffId } = original;

          if (!supportStaff) {
            return supportStaffId ? t("unavailableSupportStaff") : "—";
          }

          const name = getUserName(supportStaff);

          return canViewSupportStaff ? (
            <Link
              href={dashboardPath("users", supportStaff.userId)}
              className="hover:text-table-action focus-visible:text-table-action"
            >
              {name}
            </Link>
          ) : (
            name
          );
        },
      },
      {
        accessorKey: "status",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={users("fields.status")}
          />
        ),
        cell: ({ row }) => (
          <UserStatusBadge
            status={row.original.status}
            invitationDelivery={row.original.invitationDelivery}
          />
        ),
      },
      {
        accessorKey: "createdAt",
        enableSorting: true,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("registeredAt")}
          />
        ),
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
      {
        id: "actions",
        enableSorting: false,
        enableHiding: false,
        meta: { className: "w-10 text-end" },
        header: () => <span className="sr-only">{users("actions")}</span>,
        cell: ({ row }) => (
          <UserActionsMenu
            actorId={actorId}
            access={access}
            onAction={onAction}
            user={row.original}
            resendingInvitation={resendingInvitation}
          />
        ),
      },
    ],
    [
      common,
      t,
      users,
      container,
      actorId,
      canViewSupportStaff,
      access,
      onAction,
      resendingInvitation,
    ],
  );
  const table = useDataTable({
    data,
    rowSelection: selection.rowSelection,
    columns,
    getRowId: (row) => row.userId,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowCount: query.data?.total,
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
        url.searchParams.delete("status");
        const selected = next.find((filter) => filter.id === "status")?.value;

        if (Array.isArray(selected)) {
          for (const status of selected) {
            url.searchParams.append("status", status);
          }
        }

        window.history.replaceState(null, "", url);
      },
    },
    pagination: { state: pagination, onChange: setPagination },
    globalFilter: {
      state: search,
      onChange: (update) =>
        setSearch((current) => {
          const value = typeof update === "function" ? update(current) : update;

          return [...value].slice(0, fullNameMaxLength).join("");
        }),
    },
  });

  if (
    query.isError &&
    !searching &&
    (!query.data || isAccountReadDenied(query.error))
  ) {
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

  const empty = loading ? (
    <p role="status">{users("loading")}</p>
  ) : debouncedSearch || statuses.length ? (
    dashboard("noResults")
  ) : (
    t("empty")
  );

  return (
    <div
      className="flex flex-1 flex-col gap-4 has-[[role=toolbar]]:pb-16"
      aria-busy={loading || query.isFetching}
    >
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) =>
          id === "createdAt"
            ? t("registeredAt")
            : users(`fields.${id === "name" ? "fullName" : id}`)
        }
        searchPlaceholder={dashboard("filterSearch")}
        filters={[
          {
            columnId: "status",
            counts: new Map(
              query.data?.statusCounts.map(({ status, count }) => [
                status,
                count,
              ]),
            ),
            title: users("fields.status"),
            options: UserStatusSchema.options.map((status) => ({
              value: status,
              label: users(`statuses.${status}`),
            })),
          },
        ]}
      />
      <DataTableGrid table={table} empty={empty} />
      <DataTablePagination
        table={table}
        container={container}
        disabled={loading}
      />
      <CustomerBulkActions
        table={table}
        selected={selection.selected}
        actorId={actorId}
        canEdit={access.edit}
      />
    </div>
  );
}
