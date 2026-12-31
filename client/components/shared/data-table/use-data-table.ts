"use client";

import { useEffect, useState } from "react";
import {
  useTable,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type OnChangeFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table";
import { dataTableFeatures } from "./table-features";

type ControlledState<T> = {
  state: T;
  onChange: OnChangeFn<T>;
};

type DataTableOptions<TData extends object> = Pick<
  TableOptions<typeof dataTableFeatures, TData>,
  | "columns"
  | "data"
  | "getRowId"
  | "enableRowSelection"
  | "globalFilterFn"
  | "manualFiltering"
  | "manualPagination"
  | "manualSorting"
  | "rowCount"
> & {
  initialColumnVisibility?: ColumnVisibilityState;
  columnFilters?: ControlledState<ColumnFiltersState>;
  globalFilter?: ControlledState<string>;
  pagination?: ControlledState<PaginationState>;
  sorting?: ControlledState<SortingState>;
  rowSelection?: ControlledState<RowSelectionState>;
};

export function useDataTable<TData extends object>({
  initialColumnVisibility,
  columnFilters,
  globalFilter: controlledSearch,
  pagination: controlledPagination,
  sorting: controlledSorting,
  rowSelection: controlledSelection,
  ...options
}: DataTableOptions<TData>) {
  const [localSearch, setLocalSearch] = useState("");
  const [localSorting, setLocalSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>(initialColumnVisibility ?? {});
  const [localSelection, setLocalSelection] = useState<RowSelectionState>({});
  const [localPagination, setLocalPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const globalFilter = controlledSearch?.state ?? localSearch;
  const setGlobalFilter = controlledSearch?.onChange ?? setLocalSearch;
  const pagination = controlledPagination?.state ?? localPagination;
  const setPagination = controlledPagination?.onChange ?? setLocalPagination;

  function resetPageIndex() {
    setPagination((previous) =>
      previous.pageIndex ? { ...previous, pageIndex: 0 } : previous,
    );
  }

  const table = useTable({
    ...options,
    features: dataTableFeatures,
    defaultColumn: { enableSorting: false },
    autoResetPageIndex: false,
    state: {
      globalFilter,
      sorting: controlledSorting?.state ?? localSorting,
      columnVisibility,
      rowSelection: controlledSelection?.state ?? localSelection,
      pagination,
      ...(columnFilters && { columnFilters: columnFilters.state }),
    },
    onSortingChange: controlledSorting?.onChange ?? setLocalSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: controlledSelection?.onChange ?? setLocalSelection,
    onPaginationChange: setPagination,
    onGlobalFilterChange: (update) => {
      setGlobalFilter(update);
      resetPageIndex();
    },
    ...(columnFilters && {
      onColumnFiltersChange: (update: Updater<ColumnFiltersState>) => {
        columnFilters.onChange(update);
        resetPageIndex();
      },
    }),
  });
  const lastPage =
    options.manualPagination && options.rowCount === undefined
      ? undefined
      : Math.max(0, table.getPageCount() - 1);

  useEffect(() => {
    if (lastPage !== undefined && pagination.pageIndex > lastPage) {
      table.setPageIndex(lastPage);
    }
  }, [lastPage, pagination.pageIndex, table]);

  return table;
}
