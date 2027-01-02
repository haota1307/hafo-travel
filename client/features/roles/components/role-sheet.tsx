"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  accessibleDestinations,
  dashboardPath,
} from "@/features/dashboard/sections";
import { formatDateTime } from "@/lib/format-date-time";

import { getPermissionRows, getPermissionSelection } from "../role-permissions";
import { useCreateRole, useGetRole, useUpdateRole } from "../roles.queries";
import type { Role } from "../roles.schema";
import { getRoleErrorKey, getRoleName, isSystemRole } from "../roles-ui";
import { RoleInfoForm } from "./role-form";
import { RoleStatusBadge } from "./role-status-badge";

function RoleSheet({
  title,
  badge,
  footer,
  description,
  pending,
  onClose,
  children,
}: {
  title: string;
  badge?: ReactNode;
  footer?: ReactNode;
  description: string;
  pending: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <DashboardSheet onClose={onClose} pending={pending}>
      <DashboardSheetHeader
        title={title}
        description={description}
        badge={badge}
      />
      <DashboardSheetBody>{children}</DashboardSheetBody>
      {footer}
    </DashboardSheet>
  );
}

export function CreateRoleSheet({
  actorId,
  onClose,
}: {
  actorId: string;
  onClose: () => void;
}) {
  const t = useTranslations("roles");
  const mutation = useCreateRole(actorId);

  return (
    <RoleSheet
      title={t("add")}
      description={t("createDescription")}
      pending={mutation.isPending}
      onClose={onClose}
    >
      <RoleInfoForm
        mode="create"
        mutation={mutation}
        onCancel={onClose}
        onSaved={onClose}
      />
    </RoleSheet>
  );
}

export function RoleDetailSheet({
  actorId,
  roleId,
  editing,
  canUpdate,
  canViewAccounts,
  onDelete,
  onEdit,
  onCancelEdit,
  onSaved,
  onClose,
}: {
  actorId: string;
  roleId: string;
  editing: boolean;
  canUpdate: boolean;
  canViewAccounts: boolean;
  onDelete?: (role: Role) => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaved: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("roles");
  const nav = useTranslations("dashboard.nav");
  const locale = useLocale();
  const detail = useGetRole(actorId, roleId);
  const mutation = useUpdateRole(actorId, roleId);
  const role = detail.isSuccess ? detail.data : undefined;
  const roleName = role ? getRoleName(role, t, locale) : undefined;
  const editingRole = editing && canUpdate && (!role || !isSystemRole(role));
  const deleteButton = role && !isSystemRole(role) && onDelete && (
    <Button
      type="button"
      variant="destructive"
      disabled={mutation.isPending}
      onClick={() => onDelete(role)}
    >
      {t("delete")}
    </Button>
  );
  const detailStatus = (
    <>
      {detail.isLoading && <p role="status">{t("loadingDetail")}</p>}
      {detail.isError && (
        <div className="grid justify-items-start gap-2">
          <p role="alert">{t(getRoleErrorKey(detail.error))}</p>
          <Button variant="outline" size="sm" onClick={() => detail.refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
    </>
  );

  return (
    <RoleSheet
      title={roleName ?? t("detail")}
      description={nav("roles")}
      badge={role && <RoleStatusBadge status={role.status} />}
      footer={
        !editingRole && (
          <DashboardSheetFooter onClose={onClose} start={deleteButton}>
            {role && !isSystemRole(role) && canUpdate && (
              <Button onClick={onEdit}>{t("editRole")}</Button>
            )}
          </DashboardSheetFooter>
        )
      }
      pending={mutation.isPending}
      onClose={onClose}
    >
      {detailStatus}
      {role &&
        (editingRole ? (
          <RoleInfoForm
            mode="edit"
            role={role}
            mutation={mutation}
            footerStart={deleteButton}
            onCancel={onCancelEdit}
            onSaved={onSaved}
          />
        ) : (
          <RoleDetail role={role} canViewAccounts={canViewAccounts} />
        ))}
    </RoleSheet>
  );
}

function RoleDetail({
  role,
  canViewAccounts,
}: {
  role: Role;
  canViewAccounts: boolean;
}) {
  const t = useTranslations("roles");
  const dashboard = useTranslations("dashboard");
  const format = useFormatter();
  const tabs = useTranslations("catalogs.tabs");
  const selected = new Set(role.permissions);
  const rows = getPermissionRows();
  const grantedPermissions = rows
    .map(({ page, tab, actions }) => ({
      page,
      tab,
      actions: [...actions]
        .map(([action, permissions]) => ({
          action,
          ...getPermissionSelection(permissions, selected),
        }))
        .filter(({ checked, partial }) => checked || partial),
    }))
    .filter(({ actions }) => actions.length > 0);
  const accountsLink =
    canViewAccounts && accessibleDestinations(role.permissions).length > 0
      ? dashboardPath("users") + "?" + new URLSearchParams({ role: role.id })
      : undefined;
  const fields = [
    { label: t("fields.name"), value: role.name },

    { label: t("fields.description"), value: role.description || "—" },
    {
      label: dashboard("fields.members"),
      value: (
        <DashboardRecordLink href={accountsLink} label={t("viewAccounts")}>
          {role.memberCount === undefined
            ? accountsLink
              ? dashboard("nav.users")
              : "—"
            : format.number(role.memberCount)}
        </DashboardRecordLink>
      ),
    },
    {
      label: t("fields.createdAt"),
      value: formatDateTime(role.createdAt),
    },
    {
      label: t("fields.updatedAt"),
      value: formatDateTime(role.updatedAt),
    },
  ];

  return (
    <>
      {isSystemRole(role) && (
        <p className="text-muted-foreground">{t("systemRole")}</p>
      )}
      <DetailList items={fields} />
      <section className="grid gap-1.5">
        <h3 className="font-medium">{t("permissionSummary")}</h3>
        {grantedPermissions.length > 0 ? (
          <ul className="divide-y rounded-lg border px-3">
            {grantedPermissions.map(({ page, tab, actions }) => (
              <li
                key={tab ?? page}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2"
              >
                <span>{tab ? tabs(tab) : dashboard(`nav.${page}`)}</span>
                <div className="flex flex-wrap gap-1">
                  {actions.map(({ action, partial }) => {
                    const label = t(`permissionControls.${action}`);

                    return (
                      <Badge
                        key={action}
                        variant={partial ? "outline" : "secondary"}
                      >
                        {partial
                          ? t("partialPermission", { action: label })
                          : label}
                      </Badge>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("noPermissions")}</p>
        )}
      </section>
    </>
  );
}
