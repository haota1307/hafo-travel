"use client";

import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { downloadCsv } from "@/lib/download-csv";
import { listColumns, type DashboardRecord } from "../records";
import type { SampleSection } from "../sections";
import { useDashboardLayout } from "./dashboard-layout-context";

export function DashboardBulkActions({
  section,
  table,
}: {
  section: SampleSection;
  table: Table<DashboardRecord>;
}) {
  const t = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const records = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);

  function clear() {
    table.resetRowSelection();
  }

  function exportSelected() {
    const fields = listColumns[section].filter((field) =>
      table.getColumn(field)?.getIsVisible(),
    );
    const showStatus = table.getColumn("status")?.getIsVisible();
    downloadCsv(section, [
      [
        "ID",
        t(`primary.${section}`),
        ...fields.map((field) => t(`fields.${field}`)),
        ...(showStatus ? [t("status")] : []),
      ],
      ...records.map((row) => [
        row.id,
        row.title,
        ...fields.map((field) => row.values[field] ?? ""),
        ...(showStatus && row.status ? [t(`statuses.${row.status}`)] : []),
      ]),
    ]);
    clear();
  }

  return (
    <DataTableBulkActions
      container={container}
      count={records.length}
      entity={t("bulkEntity", { section, count: records.length })}
      onClear={clear}
    >
      <LabeledTooltip label={t("exportSelected")} portalContainer={container}>
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          aria-label={t("exportSelected")}
          onClick={exportSelected}
        >
          <Download />
        </Button>
      </LabeledTooltip>
    </DataTableBulkActions>
  );
}
