"use client";

import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Cross2Icon } from "@radix-ui/react-icons";
import { type Table } from "./table-features";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { DataTableFacetedFilter } from "./faceted-filter";
import { DataTableViewOptions } from "./view-options";

export function FilterToolbar({
  children,
  className,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role={label ? "group" : undefined}
      aria-label={label}
      className={cn("flex flex-1 flex-wrap items-center gap-2", className)}
    >
      {children}
    </div>
  );
}

export type DataTableToolbarProps<TData extends object> = {
  table: Table<TData>;
  container: HTMLElement | null;
  label: (id: string) => string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  searchPlaceholder?: string;
  searchHint?: string;
  fullWidthSearchOnMobile?: boolean;
  searchMaxLength?: number;
  searchKey?: string;
  showViewOptions?: boolean;
  filters?: {
    columnId: string;
    title: string;
    counts?: ReadonlyMap<string, number>;
    maxSelections?: number;
    options: {
      label: string;
      value: string;
      icon?: React.ComponentType<{ className?: string }>;
    }[];
  }[];
};

export function DataTableToolbar<TData extends object>({
  table,
  searchPlaceholder,
  searchHint,
  fullWidthSearchOnMobile = true,
  searchMaxLength,
  label,
  container,
  children,
  actions,
  searchKey,
  showViewOptions = true,
  filters = [],
}: DataTableToolbarProps<TData>) {
  const t = useTranslations("dashboardCommon");
  const isFiltered =
    table.state.columnFilters.length > 0 || table.state.globalFilter;

  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-2",
        fullWidthSearchOnMobile && "max-sm:justify-start",
      )}
    >
      <FilterToolbar
        className={fullWidthSearchOnMobile ? "max-sm:contents" : undefined}
      >
        <LabeledTooltip label={searchHint} portalContainer={container}>
          <Input
            aria-label={searchHint ?? searchPlaceholder}
            placeholder={searchPlaceholder}
            maxLength={searchMaxLength}
            className={cn(
              "h-8 rounded-md shadow-xs",
              fullWidthSearchOnMobile ? "w-full sm:w-64" : "w-37.5 lg:w-62.5",
            )}
            value={
              searchKey
                ? ((table.getColumn(searchKey)?.getFilterValue() as string) ??
                  "")
                : (table.state.globalFilter ?? "")
            }
            onChange={(event) => {
              if (searchKey) {
                table.getColumn(searchKey)?.setFilterValue(event.target.value);
              } else {
                table.setGlobalFilter(event.target.value);
              }
            }}
          />
        </LabeledTooltip>
        <div
          className={cn(
            "flex flex-wrap gap-2",
            fullWidthSearchOnMobile && "max-sm:contents",
          )}
        >
          {filters.map((filter) => {
            const column = table.getColumn(filter.columnId);

            if (!column) {
              return null;
            }

            return (
              <DataTableFacetedFilter
                key={filter.columnId}
                container={container}
                column={column}
                title={filter.title}
                counts={filter.counts}
                maxSelections={filter.maxSelections}
                options={filter.options}
              />
            );
          })}
        </div>
        {children}
        {isFiltered && (
          <Button
            variant="ghost"
            onClick={() => {
              table.resetColumnFilters();
              table.setGlobalFilter("");
            }}
            className="h-8 px-2 lg:px-3"
          >
            {t("reset")} <Cross2Icon className="ms-2 h-4 w-4" />
          </Button>
        )}
      </FilterToolbar>
      {(showViewOptions || actions) && (
        <div className="ms-auto flex items-center gap-2">
          {showViewOptions && (
            <DataTableViewOptions
              table={table}
              label={label}
              container={container}
            />
          )}
          {actions}
        </div>
      )}
    </div>
  );
}
