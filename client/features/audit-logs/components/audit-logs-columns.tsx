"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";

import { formatDateTime } from "@/lib/format-date-time";
import { getAuditActorName, getAuditTargetName } from "../audit-logs-ui";
import type { AuditCatalogEntry, AuditEvent } from "../audit-logs.schema";

export function useAuditLogsColumns(
  container: HTMLElement | null,
  onSelect: (event: AuditEvent) => void,
  catalog?: AuditCatalogEntry[],
) {
  const t = useTranslations("auditLogs");
  const dashboard = useTranslations("dashboard");
  const roles = useTranslations("roles");
  const locale = useLocale();

  return useMemo<ColumnDef<AuditEvent>[]>(() => {
    function label(event: AuditEvent, key?: string) {
      const entry = catalog?.find((item) => item.action === event.action);
      const value = key ? entry?.labels?.[key] : entry;

      if (value) {
        return locale === "vi" ? value.vi : value.en;
      }

      return key
        ? entry
          ? key
          : t("targets." + key)
        : t("actions." + event.action);
    }

    return [
      {
        accessorKey: "action",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.action")}
          />
        ),
        cell: ({ row }) => (
          <button
            type="button"
            className="text-start font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => onSelect(row.original)}
          >
            {label(row.original)}
          </button>
        ),
      },
      ...(["module", "actorType"] as const).map((id) => ({
        id,
        accessorFn: (event: AuditEvent) =>
          id === "module" ? event.module : event.actor.type,
        enableSorting: false,
        header: () => t("fields." + id),
        cell: ({ row }: { row: { original: AuditEvent } }) =>
          id === "module"
            ? t(
                "modules." +
                  (row.original.module ??
                    (row.original.target.type === "role"
                      ? "roles"
                      : "accounts")),
              )
            : t("actorTypes." + (row.original.actor.type ?? "unclassified")),
      })),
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
          const targetType = label(row.original, row.original.target.type);
          const name = getAuditTargetName(row.original, roles, locale);

          return (
            <div className="grid max-w-64">
              <span className="truncate">{name || targetType}</span>
              {name && (
                <span className="text-xs text-muted-foreground">
                  {targetType}{" "}
                  {row.original.target.code !== name &&
                    row.original.target.code}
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
            {getAuditActorName(row.original, t)}
          </span>
        ),
      },
      {
        id: "time",
        accessorKey: "occurredAt",
        enableSorting: true,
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
            {formatDateTime(row.original.occurredAt)}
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
              name: label(row.original),
            })}
            actions={[{ id: "view", label: t("viewDetails") }]}
            onAction={() => onSelect(row.original)}
          />
        ),
      },
    ];
  }, [catalog, container, dashboard, locale, onSelect, roles, t]);
}
