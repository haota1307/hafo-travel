"use client";

import { useMemo } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";

import { auditDateFormat, getAuditTargetName } from "../audit-logs-ui";
import type { AuditEvent } from "../audit-logs.schema";

export function useAuditLogsColumns(
  container: HTMLElement | null,
  onSelect: (event: AuditEvent) => void,
) {
  const t = useTranslations("auditLogs");
  const dashboard = useTranslations("dashboard");
  const roles = useTranslations("roles");
  const format = useFormatter();
  const locale = useLocale();

  return useMemo<ColumnDef<AuditEvent>[]>(
    () => [
      {
        accessorKey: "action",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.action")}
          />
        ),
        cell: ({ row }) => t("actions." + row.original.action),
      },
      {
        id: "target",
        accessorFn: (event) => getAuditTargetName(event, roles, locale),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.target")}
          />
        ),
        cell: ({ row }) => {
          const targetType = t("targets." + row.original.target.type);
          const name = getAuditTargetName(row.original, roles, locale);

          return (
            <div className="grid max-w-64">
              <span className="truncate">{name || targetType}</span>
              {name && (
                <span className="text-xs text-muted-foreground">
                  {targetType}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "actor",
        accessorFn: (event) => event.actor.displayName,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.actor")}
          />
        ),
        cell: ({ row }) => (
          <span className="block max-w-64 truncate">
            {row.original.actor.displayName?.trim() || t("unknownActor")}
          </span>
        ),
      },
      {
        id: "time",
        accessorKey: "occurredAt",
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.time")}
          />
        ),
        cell: ({ row }) => (
          <time dateTime={row.original.occurredAt}>
            {format.dateTime(
              new Date(row.original.occurredAt),
              auditDateFormat,
            )}
          </time>
        ),
      },
      {
        id: "actions",
        enableHiding: false,
        enableSorting: false,
        meta: { className: "w-10 text-end" },
        header: () => <span className="sr-only">{t("rowActions")}</span>,
        cell: ({ row }) => (
          <DataTableRowActionsMenu
            container={container}
            label={dashboard("viewRecord", {
              name: t("actions." + row.original.action),
            })}
            actions={[{ id: "view", label: t("viewDetails") }]}
            onAction={() => onSelect(row.original)}
          />
        ),
      },
    ],
    [container, dashboard, format, locale, onSelect, roles, t],
  );
}
