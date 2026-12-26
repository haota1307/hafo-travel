"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import type { ColumnDef } from "@/components/shared/data-table/table-features";

import { formatDateTime } from "@/lib/format-date-time";
import { getAuditActorName, getAuditTarget } from "../audit-logs-ui";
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
    const entries = new Map(catalog?.map((entry) => [entry.action, entry]));

    function label(event: AuditEvent) {
      const entry = entries.get(event.action);

      return entry
        ? locale === "vi"
          ? entry.vi
          : entry.en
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
        accessorFn: (event) => {
          const { name, code, type } = getAuditTarget(
            event,
            t,
            roles,
            locale,
            entries.get(event.action),
          );

          return name || code || type;
        },
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            container={container}
            title={t("fields.target")}
          />
        ),
        cell: ({ row }) => {
          const { name, code, type } = getAuditTarget(
            row.original,
            t,
            roles,
            locale,
            entries.get(row.original.action),
          );
          const formattedCode = code && /^\d+$/.test(code) ? "#" + code : code;
          const description =
            name && code !== name
              ? [type, formattedCode].filter(Boolean).join(" · ")
              : type;

          return (
            <div className="grid max-w-64">
              <span className="truncate">{name || formattedCode || type}</span>
              {(name || code) && (
                <span className="truncate text-xs text-muted-foreground">
                  {description}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "actor",
        accessorFn: (event) => getAuditActorName(event, t),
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
