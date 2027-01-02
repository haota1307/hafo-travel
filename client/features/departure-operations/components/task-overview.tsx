"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Cross2Icon } from "@radix-ui/react-icons";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { DataTableFacetedFilter } from "@/components/shared/data-table/faceted-filter";
import type { ColumnDef } from "@/components/shared/data-table/table-features";
import { FilterToolbar } from "@/components/shared/data-table/toolbar";
import { useDataTable } from "@/components/shared/data-table/use-data-table";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { formatDateOnly } from "@/lib/format-date-time";
import type { TaskSummary } from "../departure-operations.schema";

const columns: ColumnDef<TaskSummary>[] = [
  {
    accessorKey: "status",
    filterFn: ({ original }, _, values: string[]) =>
      values.some(
        (value) =>
          value === original.status ||
          (value === "open" && original.status !== "completed"),
      ),
  },
  {
    id: "due",
    accessorFn: ({ overdue, dueToday }) =>
      overdue ? "overdue" : dueToday ? "dueToday" : "",
    filterFn: (row, id, values: string[]) => values.includes(row.getValue(id)),
  },
  {
    accessorKey: "kind",
    filterFn: (row, id, values: string[]) => values.includes(row.getValue(id)),
  },
  {
    accessorKey: "operatorId",
    filterFn: ({ original }, _, values: string[]) =>
      values.some(
        (value) =>
          value === original.operatorId || (value === "mine" && original.mine),
      ),
  },
  {
    accessorKey: "departureId",
    filterFn: (row, id, values: string[]) => values.includes(row.getValue(id)),
  },
];

export function TaskOverview({
  items,
  canViewAll,
  onView,
}: {
  items: TaskSummary[];
  canViewAll: boolean;
  onView: (id: string) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.tasks");
  const dashboard = useTranslations("dashboardCommon");
  const { container } = useDashboardLayout();
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const table = useDataTable({
    data: items,
    columns,
    manualPagination: true,
    columnFilters: { state: filters, onChange: setFilters },
  });
  const matches = table.getRowModel().rows;
  const openCount = matches.filter(
    ({ original }) => original.status !== "completed",
  ).length;
  const choices = [
    {
      id: "status",
      title: t("status"),
      options: (["open", "pending", "processing", "completed"] as const).map(
        (value) => ({ value, label: t(value) }),
      ),
    },
    {
      id: "due",
      title: t("due"),
      options: (["dueToday", "overdue"] as const).map((value) => ({
        value,
        label: t(value),
      })),
    },
    {
      id: "kind",
      title: t("kind"),
      options: Array.from(new Set(items.map((item) => item.kind)), (value) => ({
        value,
        label: t(value),
      })),
    },
    ...(canViewAll
      ? [
          {
            id: "operatorId",
            title: t("operator"),
            options: [
              { value: "mine", label: t("mine") },
              ...Array.from(
                new Map(
                  items
                    .filter((item) => item.operatorId)
                    .map((item) => [item.operatorId, item.operatorName]),
                ),
                ([value, label]) => ({ value, label }),
              ),
            ],
          },
        ]
      : []),
    {
      id: "departureId",
      title: t("departure"),
      options: Array.from(
        new Map(items.map((item) => [item.departureId, item.departureCode])),
        ([value, label]) => ({ value, label }),
      ),
    },
  ];

  return (
    <>
      <FilterToolbar label={t("overview")} className="flex-none">
        {choices.map(({ id, title, options }) => (
          <DataTableFacetedFilter
            key={id}
            column={table.getColumn(id)}
            container={container}
            title={title}
            options={options}
            maxSelections={1}
          />
        ))}
        {filters.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setFilters([])}
          >
            {dashboard("reset")}
            <Cross2Icon aria-hidden />
          </Button>
        )}
      </FilterToolbar>
      <div className="divide-y rounded-lg border text-sm">
        <p role="status" className="px-4 py-2 text-muted-foreground">
          {t.rich("openCount", {
            count: openCount,
            number: (value) => (
              <span className="text-destructive">{value}</span>
            ),
          })}
        </p>
        {!matches.length && (
          <p role="status" className="p-6 text-center text-muted-foreground">
            {t(items.length ? "noMatches" : "empty")}
          </p>
        )}
        {matches.map(({ original: item }) => (
          <button
            type="button"
            key={`${item.id}-${item.kind}`}
            onClick={() => onView(item.departureId)}
            className="grid w-full cursor-pointer gap-2 px-4 py-3 text-start [overflow-wrap:anywhere] hover:bg-muted/50 sm:grid-cols-[1fr_auto]"
          >
            <span>
              <strong>
                {t("taskForDeparture", {
                  task: t(item.kind),
                  code: item.departureCode,
                })}
              </strong>
              <span className="block">{item.content}</span>
              <span className="block text-muted-foreground">
                {item.operatorId && item.dueDate ? (
                  <>
                    {item.operatorName} · {formatDateOnly(item.dueDate)}
                  </>
                ) : (
                  t("awaitingAssignment")
                )}
              </span>
            </span>
            <span className="sm:text-end">
              {t(item.status)}
              {item.overdue && (
                <span className="block text-destructive">{t("overdue")}</span>
              )}
              {item.dueToday && <span className="block">{t("dueToday")}</span>}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
