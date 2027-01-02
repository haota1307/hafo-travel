"use client";

import { useTourDuration } from "@/features/tours/use-tour-duration";
import { useTranslations } from "next-intl";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import {
  StatusBadge,
  type StatusBadgeTone,
} from "@/components/shared/status-badge";
import type { TourLocaleState, TourSummary } from "../tours.schema";

export type TourRowAction = "view" | "information" | "edit" | "delete";

const versionTones = {
  published: "success",
  publishedWithDraft: "warning",
  draft: "neutral",
  missingLocale: "neutral",
} satisfies Record<string, StatusBadgeTone>;

export function getTourVersionStatus(state?: TourLocaleState) {
  if (state?.publishedAt) {
    return state.hasUnpublishedChanges ? "publishedWithDraft" : "published";
  }

  return state?.version ? "draft" : "missingLocale";
}

export function TourVersionBadge({ state }: { state?: TourLocaleState }) {
  const t = useTranslations("tourManagement");
  const dashboard = useTranslations("dashboard");
  const status = getTourVersionStatus(state);

  return (
    <StatusBadge tone={versionTones[status]}>
      {status === "published" ? dashboard("statuses.published") : t(status)}
    </StatusBadge>
  );
}

export function useTourColumns({
  container,
  canEdit,
  canDelete,
  onAction,
}: {
  container: HTMLElement | null;
  canEdit: boolean;
  canDelete: boolean;
  onAction: (action: TourRowAction, tour: TourSummary) => void;
}): ColumnDef<TourSummary>[] {
  const t = useTranslations("tourManagement");
  const common = useTranslations("dashboardCommon");
  const formatDuration = useTourDuration();
  const dashboard = useTranslations("dashboard");

  return [
    createSelectionColumn<TourSummary>(
      common("selectAll"),
      (tour) => common("selectRow") + " · " + tour.title,
    ),
    {
      accessorKey: "title",
      enableSorting: true,
      meta: { className: "w-1/2 min-w-48 max-w-0" },
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={t("title")}
        />
      ),
      enableHiding: false,
      cell: ({ row }) => (
        <LabeledTooltip label={row.original.title} portalContainer={container}>
          <button
            type="button"
            className="line-clamp-2 max-w-full text-start font-medium wrap-anywhere whitespace-normal hover:text-table-action focus-visible:text-table-action"
            onClick={() => onAction("view", row.original)}
          >
            {row.original.title}
          </button>
        </LabeledTooltip>
      ),
    },
    {
      accessorKey: "locationLabel",
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={t("locationLabel")}
        />
      ),
    },
    {
      accessorKey: "durationDays",
      enableSorting: true,
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={dashboard("fields.duration")}
        />
      ),
      cell: ({ row }) => formatDuration(row.original),
    },
    ...(["vi", "en"] as const).map<ColumnDef<TourSummary>>((locale) => ({
      id: locale,
      header: ({ column }) => (
        <DataTableColumnHeader
          container={container}
          column={column}
          title={locale.toUpperCase()}
        />
      ),
      accessorFn: (tour: TourSummary) =>
        getTourVersionStatus(
          tour.locales.find((state) => state.locale === locale),
        ),
      cell: ({ row }) => {
        const state = row.original.locales.find(
          (item) => item.locale === locale,
        );

        return getTourVersionStatus(state) === "missingLocale" ? null : (
          <TourVersionBadge state={state} />
        );
      },
    })),
    {
      id: "status",
      accessorFn: (tour) =>
        tour.locales.some((state) => state.publishedAt) ? "published" : "draft",
      enableHiding: false,
      enableSorting: false,
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => (
        <DataTableRowActionsMenu<TourRowAction>
          container={container}
          label={t("actionsFor", { name: row.original.title })}
          actions={[
            { id: "view", label: dashboard("viewDetails") },
            ...(canEdit
              ? [
                  { id: "information" as const, label: t("editInformation") },
                  { id: "edit" as const, label: t("edit") },
                ]
              : []),
            ...(canDelete
              ? [
                  {
                    id: "delete" as const,
                    label: t("delete"),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          onAction={(action) => onAction(action, row.original)}
        />
      ),
    },
  ];
}
