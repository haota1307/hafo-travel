"use client";

import { useLocale, useTranslations } from "next-intl";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { navigation } from "@/features/dashboard/sections";
import { cn } from "@/lib/utils";

import {
  applyPermissionChanges,
  getPermissionRows,
  getPermissionSelection,
  permissionActions,
} from "../role-permissions";
import { getRoleName, isSystemRole } from "../roles-ui";
import type { Role, RolePermissionChanges } from "../roles.schema";

const featureColumn =
  "sticky start-0 z-10 w-48 min-w-36 max-w-48 px-3 whitespace-normal sm:min-w-48";

function PermissionCheckbox({
  permissions,
  selected,
  label,
  disabled,
  onChange,
}: {
  permissions: string[];
  selected: ReadonlySet<string>;
  label: string;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { checked, partial } = getPermissionSelection(permissions, selected);

  return (
    <Checkbox
      aria-label={label}
      checked={checked}
      indeterminate={partial}
      disabled={disabled}
      onCheckedChange={onChange}
      className={
        partial
          ? "border-primary bg-primary text-primary-foreground before:h-0.5 before:w-2 before:rounded-sm before:bg-current dark:bg-primary [&>[data-slot=checkbox-indicator]]:hidden"
          : undefined
      }
    />
  );
}

export function PermissionMatrix({
  roles,
  catalog,
  pending,
  editable,
  onChange,
}: {
  roles: Role[];
  catalog: ReadonlySet<string>;
  pending?: { id: string; permissions: RolePermissionChanges };
  editable: boolean;
  onChange: (role: Role, permissions: string[], checked: boolean) => void;
}) {
  const t = useTranslations("roles");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const rows = getPermissionRows(catalog);
  const actions = permissionActions.map((action) => ({
    action,
    permissions: rows.flatMap((row) => row.actions.get(action) ?? []),
    label: t(`permissionControls.${action}`),
  }));
  const columnCount = actions.length;
  const columns = roles.map((role) => {
    const changes = pending?.id === role.id ? pending.permissions : undefined;

    return {
      role,
      name: getRoleName(role, t, locale),
      system: isSystemRole(role),
      canEdit: editable && role.name !== "client",
      changes,
      selected: new Set(
        changes
          ? applyPermissionChanges(role.permissions, changes)
          : role.permissions,
      ),
    };
  });

  function renderRow({ page, actions: rowActions }: (typeof rows)[number]) {
    const name = dashboard(`nav.${page}`);

    return (
      <TableRow key={page} className="group/row">
        <TableHead
          scope="row"
          className={cn(
            featureColumn,
            "border-b bg-background py-2 wrap-break-word group-hover/row:bg-muted",
          )}
        >
          {name}
        </TableHead>
        {columns.flatMap(
          ({ role, name: roleName, canEdit, selected, changes }) =>
            actions.map(({ action, label }, index) => {
              const permissions = rowActions.get(action);

              return (
                <TableCell
                  key={`${role.id}-${action}`}
                  className={cn(
                    "border-b text-center [&:has([role=checkbox])]:pr-2",
                    index === 0 && "border-s",
                    permissions?.some((permission) =>
                      changes?.has(permission),
                    ) && "bg-primary/10",
                  )}
                >
                  {permissions ? (
                    <div className="flex justify-center">
                      <PermissionCheckbox
                        label={t("matrix.checkbox", {
                          role: roleName,
                          feature: name,
                          action: label,
                        })}
                        permissions={permissions}
                        selected={selected}
                        disabled={!canEdit}
                        onChange={(value) => onChange(role, permissions, value)}
                      />
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              );
            }),
        )}
      </TableRow>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border [&>[data-slot=table-container]]:max-h-[min(65dvh,40rem)]">
      <Table
        className="border-separate border-spacing-0"
        aria-label={dashboard("nav.permissions")}
        aria-busy={!!pending}
      >
        <colgroup span={1} />
        {columns.map(({ role }) => (
          <colgroup key={role.id} span={columnCount} />
        ))}
        <TableHeader className="sticky top-0 z-20 bg-background">
          <TableRow className="hover:bg-transparent">
            <TableHead
              rowSpan={2}
              scope="col"
              className={cn(featureColumn, "border-b bg-background")}
            >
              {t("matrix.feature")}
            </TableHead>
            {columns.map(({ role, name, system }) => (
              <TableHead
                key={role.id}
                scope="colgroup"
                colSpan={columnCount}
                className="border-s border-b px-3 py-2 text-center whitespace-normal"
              >
                <span className="wrap-break-word font-semibold">{name}</span>
                {system && (
                  <span className="ms-1.5 whitespace-nowrap rounded bg-background px-1.5 py-0.5 text-xs text-muted-foreground">
                    {t("matrix.systemRole")}
                  </span>
                )}
              </TableHead>
            ))}
          </TableRow>
          <TableRow className="hover:bg-transparent">
            {columns.flatMap(({ role, name, selected, canEdit }) =>
              actions.map(({ action, label, permissions }, index) => (
                <TableHead
                  key={`${role.id}-${action}`}
                  scope="col"
                  className={cn(
                    "min-w-12 border-b px-2 py-1.5 text-center text-xs text-muted-foreground [&:has([role=checkbox])]:pr-2",
                    index === 0 && "border-s",
                  )}
                >
                  <div className="flex flex-col items-center gap-1.5">
                    {label}
                    {permissions.length > 0 ? (
                      <PermissionCheckbox
                        label={t("matrix.columnCheckbox", {
                          role: name,
                          action: label,
                        })}
                        permissions={permissions}
                        selected={selected}
                        disabled={!canEdit}
                        onChange={(value) => onChange(role, permissions, value)}
                      />
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                </TableHead>
              )),
            )}
          </TableRow>
        </TableHeader>
        {navigation.map(({ label, pages }) => {
          const group = rows.filter(({ page }) => pages.includes(page));

          if (!group.length) {
            return null;
          }

          return (
            <TableBody key={label ?? pages[0]}>
              {label && (
                <TableRow className="bg-muted/50">
                  <TableHead
                    scope="rowgroup"
                    colSpan={1 + columns.length * columnCount}
                    className="h-8 px-3 text-xs font-medium text-muted-foreground uppercase"
                  >
                    <span className="sticky start-3">{dashboard(label)}</span>
                  </TableHead>
                </TableRow>
              )}
              {group.map(renderRow)}
            </TableBody>
          );
        })}
      </Table>
    </div>
  );
}
