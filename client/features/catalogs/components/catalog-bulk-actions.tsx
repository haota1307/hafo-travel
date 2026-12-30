"use client";

import { useState } from "react";
import { CircleArrowUp, Download, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { BulkChoiceMenu } from "@/features/dashboard/components/bulk-choice-menu";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import type { CatalogTab } from "@/features/dashboard/permissions.generated";
import { catalogSlugs } from "@/features/dashboard/sections";
import { downloadCsv } from "@/lib/download-csv";
import {
  canApplyAction,
  type CatalogItem,
  type CatalogSelection,
  type useCatalogBulkMutation,
} from "../catalog-bulk.queries";

export function CatalogBulkActions<T extends CatalogItem>({
  table,
  labels,
  catalog,
  access,
  bulk,
  getDuplicateAges,
}: {
  table: Table<T>;
  labels: Record<string, string>;
  catalog: CatalogTab;
  access: { canEdit: boolean; canDelete: boolean };
  bulk: ReturnType<typeof useCatalogBulkMutation>;
  getDuplicateAges?: (ids: string[]) => Map<string, string>;
}) {
  const t = useTranslations("catalogs.bulk");
  const catalogs = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const common = useTranslations("template");
  const { container } = useDashboardLayout();
  const selected = table.getFilteredSelectedRowModel().rows;
  const targets = {
    activate: eligibleIds("activate"),
    deactivate: eligibleIds("deactivate"),
    delete: eligibleIds("delete"),
  };
  const choices = (["activate", "deactivate"] as const)
    .filter((action) => targets[action].length > 0)
    .map((action) => ({ value: action, label: t(action) }));
  const [selection, setSelection] = useState<
    CatalogSelection & { description: string }
  >();

  function eligibleIds(action: CatalogSelection["action"]) {
    return selected
      .filter(({ original }) => canApplyAction(original, action))
      .map(({ original }) => original.id);
  }

  function prepare(action: CatalogSelection["action"]) {
    const ids = targets[action];
    const confirmedAges =
      action !== "delete" && getDuplicateAges
        ? getDuplicateAges(ids)
        : new Map<string, string>();
    const description = [
      t(action === "delete" ? "confirmDelete" : "confirmStatus", {
        count: ids.length,
        total: selected.length,
      }),
      selected.some(({ original }) => original.isDefault)
        ? t("skipDefault")
        : "",
      confirmedAges.size ? t("duplicateAges") : "",
    ]
      .filter(Boolean)
      .join(" ");

    setSelection({ action, ids, confirmedAges, description });
  }

  function exportSelected() {
    const fields = table.getVisibleLeafColumns().filter(({ id }) => labels[id]);

    downloadCsv(catalogSlugs[catalog], [
      ["ID", ...fields.map(({ id }) => labels[id])],
      ...selected.map((row) => [
        row.original.id,
        ...fields.map(({ id }) => {
          if (id === "status") {
            return catalogs(row.original.active ? "active" : "inactive");
          }
          if (id === "isDefault") {
            return row.original.isDefault ? labels[id] : "";
          }

          return String(row.getValue(id) ?? "");
        }),
      ]),
    ]);
    table.resetRowSelection();
  }

  function apply(input: CatalogSelection) {
    bulk.mutate(input, {
      onSuccess: (updated) => {
        const failed = input.ids.length - updated.length;

        table.setRowSelection((previous) => {
          const next = { ...previous };

          for (const id of updated) {
            delete next[id];
          }

          return next;
        });
        toast.add({
          type: failed ? "error" : "success",
          title: failed
            ? t("partial", { count: updated.length, failed })
            : t("done", { count: updated.length }),
        });
      },
      onError: () => toast.add({ type: "error", title: t("failed") }),
      onSettled: () => setSelection(undefined),
    });
  }

  return (
    <>
      <DataTableBulkActions
        count={selected.length}
        entity={dashboard("bulkEntity", {
          section: catalog,
          count: selected.length,
        })}
        container={container}
        onClear={() => table.resetRowSelection()}
      >
        {access.canEdit && choices.length > 0 && (
          <BulkChoiceMenu
            label={common("updateStatus")}
            icon={<CircleArrowUp />}
            choices={choices}
            disabled={bulk.isPending}
            onSelect={prepare}
          />
        )}
        {access.canDelete && targets.delete.length > 0 && (
          <LabeledTooltip
            label={t("deleteSelected")}
            portalContainer={container}
          >
            <Button
              variant="destructive"
              size="icon"
              className="size-8"
              aria-label={t("deleteSelected")}
              disabled={bulk.isPending}
              onClick={() => prepare("delete")}
            >
              <Trash2 />
            </Button>
          </LabeledTooltip>
        )}
        <LabeledTooltip
          label={dashboard("exportSelected")}
          portalContainer={container}
        >
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            aria-label={dashboard("exportSelected")}
            onClick={exportSelected}
          >
            <Download />
          </Button>
        </LabeledTooltip>
      </DataTableBulkActions>
      {selection && (
        <ConfirmDialog
          portalContainer={container}
          title={t(`${selection.action}Selected`)}
          description={selection.description}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t(selection.action)}
          confirmVariant={
            selection.action === "delete" ? "destructive" : "default"
          }
          pending={bulk.isPending}
          onCancel={() => setSelection(undefined)}
          onConfirm={() => apply(selection)}
        />
      )}
    </>
  );
}
