"use client";

import { useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { StatusBadge } from "@/components/shared/status-badge";

import type { ContentLocale, ContentSummary } from "../website-content.schema";

export type ContentRowAction = "view" | "edit" | "owner" | "delete" | "restore";

export function getContentVersionStatus(
  page: ContentSummary,
  locale: ContentLocale,
) {
  const state = page.locales.find((entry) => entry.locale === locale);

  if (state?.publishedVersion) {
    return state.version > state.publishedVersion
      ? "publishedWithDraft"
      : "published";
  }

  return state?.version ? "draft" : "missing";
}

export function useContentColumns({
  container,
  canEdit,
  canDelete,
  onAction,
}: {
  container: HTMLElement | null;
  canEdit: boolean;
  canDelete: boolean;
  onAction: (action: ContentRowAction, page: ContentSummary) => void;
}): ColumnDef<ContentSummary>[] {
  const t = useTranslations("websiteContent");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");

  return [
    createSelectionColumn<ContentSummary>(
      common("selectAll"),
      (page) => `${common("selectRow")} · ${page.title}`,
    ),
    {
      accessorKey: "title",
      enableSorting: true,
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("title")}
          container={container}
        />
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="block min-w-0 max-w-80 truncate text-start font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => onAction("view", row.original)}
          >
            {row.original.title}
          </button>
          {row.original.archived && (
            <StatusBadge tone="neutral" className="shrink-0">
              {t("deleted")}
            </StatusBadge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "path",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={dashboard("fields.path")}
          container={container}
        />
      ),
      cell: ({ row }) => row.original.path || "/",
    },
    {
      accessorKey: "ownerName",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={dashboard("fields.owner")}
          container={container}
        />
      ),
    },
    ...(["vi", "en"] as const).map<ColumnDef<ContentSummary>>((locale) => ({
      id: locale,
      accessorFn: (page) => getContentVersionStatus(page, locale),
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={locale.toUpperCase()}
          container={container}
        />
      ),
      cell: ({ row }) => {
        const status = getContentVersionStatus(row.original, locale);

        if (status === "missing") {
          return null;
        }

        const tone =
          status === "published"
            ? "success"
            : status === "publishedWithDraft"
              ? "warning"
              : "neutral";

        return <StatusBadge tone={tone}>{t(status)}</StatusBadge>;
      },
    })),
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => {
        const page = row.original;

        return (
          <DataTableRowActionsMenu<ContentRowAction>
            container={container}
            label={t("actionsFor", { title: page.title })}
            actions={[
              { id: "view", label: dashboard("viewDetails") },
              ...(canEdit && !page.archived
                ? [
                    { id: "edit" as const, label: t("edit") },
                    { id: "owner" as const, label: t("assign") },
                  ]
                : []),
              ...(canDelete && page.kind === "page"
                ? [
                    page.archived
                      ? { id: "restore" as const, label: t("restore") }
                      : {
                          id: "delete" as const,
                          label: t("delete"),
                          destructive: true,
                        },
                  ]
                : []),
            ]}
            onAction={(action) => onAction(action, page)}
          />
        );
      },
    },
  ];
}
