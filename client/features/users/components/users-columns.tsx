"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import { getRoleName } from "@/features/roles/roles-ui";

import type { InternalUser } from "../users.schema";
import { getUserName } from "../users-ui";
import { UserActionsMenu, type UserActionProps } from "./user-row-actions";
import { UserStatusBadge } from "./user-status-badge";

export function useUsersColumns({
  actorId,
  access,
  resendingInvitation,
  onAction,
  container,
}: UserActionProps & { container: HTMLElement | null }) {
  const t = useTranslations("users");
  const roles = useTranslations("roles");
  const common = useTranslations("template");
  const locale = useLocale();

  return useMemo<ColumnDef<InternalUser>[]>(() => {
    const roleLabel = (user: InternalUser) =>
      getRoleName(user.role, roles, locale);
    const headers = {
      name: t("fields.fullName"),
      email: t("fields.email"),
      phoneNumber: t("fields.phoneNumber"),
      role: t("fields.role"),
      status: t("fields.status"),
    };
    const columns: ColumnDef<InternalUser>[] = [
      createSelectionColumn<InternalUser>(
        common("selectAll"),
        (user) => common("selectRow") + " · " + getUserName(user),
      ),
      {
        id: "name",
        accessorFn: getUserName,
        enableSorting: true,
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={headers.name}
          />
        ),
        cell: ({ row, getValue }) =>
          access.detail ? (
            <button
              type="button"
              onClick={() => onAction("viewDetails", row.original)}
              className="block max-w-80 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
            >
              {String(getValue())}
            </button>
          ) : (
            <span className="block max-w-80 truncate font-medium">
              {String(getValue())}
            </span>
          ),
      },
      {
        accessorKey: "email",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={headers.email}
          />
        ),
        cell: ({ row }) => (
          <LabeledTooltip
            label={row.original.email}
            portalContainer={container}
          >
            <span className="block max-w-64 truncate" tabIndex={0}>
              {row.original.email}
            </span>
          </LabeledTooltip>
        ),
      },
      {
        accessorKey: "phoneNumber",
        enableSorting: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={headers.phoneNumber}
          />
        ),
        cell: ({ row }) => row.original.phoneNumber || "—",
      },
      {
        id: "role",
        accessorFn: (user) => user.role.id,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={headers.role}
          />
        ),
        filterFn: (row, columnId, values: string[]) =>
          values.includes(row.getValue(columnId)),
        cell: ({ row }) => (
          <LabeledTooltip
            label={roleLabel(row.original)}
            portalContainer={container}
          >
            <span className="block max-w-64 truncate" tabIndex={0}>
              {roleLabel(row.original)}
            </span>
          </LabeledTooltip>
        ),
      },
      {
        accessorKey: "status",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={headers.status}
          />
        ),
        filterFn: (row, columnId, values: string[]) =>
          values.includes(row.getValue(columnId)),
        cell: ({ row }) => (
          <UserStatusBadge
            status={row.original.status}
            invitationDelivery={row.original.invitationDelivery}
          />
        ),
      },
    ];

    if (access.detail) {
      columns.push({
        id: "actions",
        enableHiding: false,
        enableSorting: false,
        meta: { className: "w-10 text-end" },
        header: () => <span className="sr-only">{t("actions")}</span>,
        cell: ({ row }) => (
          <UserActionsMenu
            actorId={actorId}
            user={row.original}
            access={access}
            resendingInvitation={resendingInvitation}
            onAction={onAction}
          />
        ),
      });
    }

    return columns;
  }, [
    access,
    actorId,
    common,
    container,
    locale,
    onAction,
    resendingInvitation,
    roles,
    t,
  ]);
}
