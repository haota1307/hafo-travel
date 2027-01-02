"use client";

import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";

import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { TooltipButton } from "@/components/shared/tooltip-button";
import { useDashboardLayout } from "./dashboard-layout-context";

export function DashboardBulkActions<TData extends object>({
  table,
  section,
  count,
  children,
}: {
  table: Table<TData>;
  section: string;
  count: number;
  children: ReactNode;
}) {
  const { container } = useDashboardLayout();
  const t = useTranslations("dashboard");

  return (
    <DataTableBulkActions
      container={container}
      count={count}
      entity={t("bulkEntity", { section, count })}
      onClear={() => table.resetRowSelection()}
    >
      {children}
    </DataTableBulkActions>
  );
}

export function ExportSelectedButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  const t = useTranslations("dashboard");

  return (
    <TooltipButton
      type="button"
      variant="outline"
      size="icon"
      className="size-8"
      aria-label={t("exportSelected")}
      disabled={disabled}
      onClick={onClick}
    >
      <Download />
    </TooltipButton>
  );
}
