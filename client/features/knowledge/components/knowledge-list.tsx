import { useState } from "react";
import type { RowSelectionState, Updater } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { CircleArrowUp, FileText, Map, PanelsTopLeft } from "lucide-react";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import { DataTableColumnHeader } from "@/components/shared/data-table/column-header";
import { DataTableGrid } from "@/components/shared/data-table/grid";
import { DataTablePagination } from "@/components/shared/data-table/pagination";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { createSelectionColumn } from "@/components/shared/data-table/selection-column";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { DataTableToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { BulkChoiceMenu } from "@/features/dashboard/components/bulk-choice-menu";
import { toast } from "@/components/ui/toast";
import { normalizeSearch } from "@/features/dashboard/sections";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { formatDateTime } from "@/lib/format-date-time";
import {
  bulkSelectionLimit,
  type BulkStatusChange,
  LocaleSchema,
  StatusSchema,
  type KnowledgeItem,
  type KnowledgeChange,
} from "../knowledge.schema";

export type KnowledgeAction =
  Exclude<KnowledgeChange["action"], "save" | "bulkStatus"> | "edit" | "view";

const tones = {
  ready: "success",
  disabled: "neutral",
  failed: "error",
  empty: "warning",
} as const;
const icons = { manual: FileText, tour: Map, page: PanelsTopLeft };

export function KnowledgeStatus({
  status,
}: {
  status: KnowledgeItem["status"];
}) {
  const t = useTranslations("Knowledge.statuses");

  return <StatusBadge tone={tones[status]}>{t(status)}</StatusBadge>;
}

export function KnowledgeList({
  items,
  automatic,
  loading,
  pending,
  canEdit,
  canDelete,
  onAction,
  onBulkStatus,
}: {
  items: KnowledgeItem[];
  automatic: boolean;
  loading: boolean;
  pending: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAction: (action: KnowledgeAction, item: KnowledgeItem) => void;
  onBulkStatus: (change: BulkStatusChange, clearSelection: () => void) => void;
}) {
  const t = useTranslations("Knowledge");
  const common = useTranslations("dashboardCommon");
  const dashboard = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const [selection, setSelection] = useState<RowSelectionState>({});
  const canSelect = canEdit && !automatic;
  const labels: Record<string, string> = {
    title: t("title"),
    locale: t("language"),
    status: t("status"),
    chunks: t("chunks"),
    updatedAt: t(automatic ? "synced" : "updated"),
  };
  const columns: ColumnDef<KnowledgeItem>[] = [
    {
      accessorKey: "title",
      enableHiding: false,
      enableSorting: true,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={labels.title}
          container={container}
        />
      ),
      cell: ({ row }) => {
        const item = row.original;
        const Icon = icons[item.kind];

        return (
          <button
            type="button"
            className="flex items-center gap-3 text-start font-medium hover:text-table-action focus-visible:text-table-action"
            onClick={() => onAction("view", item)}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="size-4" />
            </span>
            <span className="max-w-sm whitespace-normal wrap-anywhere">
              {item.title}
              {automatic && (
                <span className="block text-xs font-normal text-muted-foreground">
                  {t(`kinds.${item.kind}`)}
                </span>
              )}
            </span>
          </button>
        );
      },
    },
    {
      accessorKey: "locale",
      header: labels.locale,
      filterFn: (row, id, values: string[]) =>
        values.includes(row.getValue(id)),
      cell: ({ row }) => t(`languages.${row.original.locale}`),
    },
    {
      accessorKey: "status",
      header: labels.status,
      filterFn: (row, id, values: string[]) =>
        values.includes(row.getValue(id)),
      cell: ({ row }) => <KnowledgeStatus status={row.original.status} />,
    },
    {
      accessorKey: "chunks",
      header: labels.chunks,
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.chunks}</span>
      ),
    },
    {
      accessorKey: "updatedAt",
      enableSorting: true,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={labels.updatedAt}
          container={container}
        />
      ),
      cell: ({ row }) => (
        <time dateTime={row.original.updatedAt} className="tabular-nums">
          {formatDateTime(row.original.updatedAt)}
        </time>
      ),
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      meta: { className: "w-10 text-end" },
      header: () => <span className="sr-only">{dashboard("detail")}</span>,
      cell: ({ row }) => {
        const item = row.original;
        const actions: KnowledgeAction[] = ["view"];

        if (canEdit) {
          if (automatic) {
            actions.push("sync");
          } else {
            actions.push(
              "edit",
              item.status === "ready" ? "disable" : "enable",
            );
          }
        }
        if (!automatic && canDelete) {
          actions.push("delete");
        }

        return (
          <DataTableRowActionsMenu
            container={container}
            label={t("actions", { title: item.title })}
            actions={actions.map((id) => ({
              id,
              label: t(id),
              destructive: id === "delete",
            }))}
            onAction={(action) => onAction(action, item)}
          />
        );
      },
    },
  ];

  if (canSelect) {
    columns.unshift(
      createSelectionColumn<KnowledgeItem>(t("bulk.selectAll"), (item) =>
        t("bulk.select", { title: item.title }),
      ),
    );
  }

  const table = useDataTable({
    columns,
    data: items,
    getRowId: (item) => item.id + ":" + item.updatedAt,
    rowSelection: { state: selection, onChange: changeSelection },
    enableRowSelection: ({ original }) =>
      canSelect &&
      !pending &&
      original.kind === "manual" &&
      original.status !== "empty",
    globalFilterFn: (row, _id, value) =>
      normalizeSearch(row.original.title).includes(
        normalizeSearch(String(value)),
      ),
  });
  const selected = table.getFilteredSelectedRowModel().rows;
  const targets = {
    enable: selected.filter(
      ({ original }) =>
        original.status === "disabled" || original.status === "failed",
    ),
    disable: selected.filter(({ original }) => original.status === "ready"),
  };

  function changeSelection(update: Updater<RowSelectionState>) {
    const next = typeof update === "function" ? update(selection) : update;
    const visible = table.getFilteredRowModel().rowsById;
    const ids = Object.keys(next).filter((id) => visible[id]?.getCanSelect());

    if (ids.length > bulkSelectionLimit) {
      toast.add({
        type: "error",
        title: t("bulk.limit", { count: bulkSelectionLimit }),
      });

      return;
    }

    setSelection(Object.fromEntries(ids.map((id) => [id, true] as const)));
  }

  function clearSelection() {
    table.resetRowSelection();
  }

  function confirmSelection(status: BulkStatusChange["status"]) {
    const items = targets[status].map(({ original: { id, updatedAt } }) => ({
      id,
      updatedAt,
    }));

    onBulkStatus({ action: "bulkStatus", status, items }, clearSelection);
  }

  return (
    <div className="flex flex-1 flex-col gap-4" aria-busy={loading}>
      <DataTableToolbar
        table={table}
        container={container}
        label={(id) => labels[id]}
        searchPlaceholder={t("search")}
        filters={[
          {
            columnId: "status",
            title: labels.status,
            options: StatusSchema.options
              .filter((status) => !automatic || status !== "disabled")
              .map((value) => ({ value, label: t(`statuses.${value}`) })),
          },
          {
            columnId: "locale",
            title: labels.locale,
            options: LocaleSchema.options.map((value) => ({
              value,
              label: t(`languages.${value}`),
            })),
          },
        ]}
      />
      <DataTableGrid
        table={table}
        empty={
          loading ? (
            <p role="status">{t("loading")}</p>
          ) : items.length ? (
            dashboard("noResults")
          ) : (
            t(automatic ? "noSources" : "noDocuments")
          )
        }
      />
      <DataTablePagination
        table={table}
        container={container}
        disabled={loading}
      />
      {canSelect && (
        <DataTableBulkActions
          count={selected.length}
          entity={t("bulk.entity", { count: selected.length })}
          container={container}
          onClear={clearSelection}
        >
          <BulkChoiceMenu
            label={common("updateStatus")}
            icon={<CircleArrowUp />}
            choices={(
              [
                { value: "enable", label: t("enable") },
                { value: "disable", label: t("disable") },
              ] as const
            ).filter(({ value }) => targets[value].length > 0)}
            disabled={pending}
            onSelect={confirmSelection}
          />
        </DataTableBulkActions>
      )}
    </div>
  );
}
