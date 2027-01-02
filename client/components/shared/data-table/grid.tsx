"use client";

import { flexRender } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { Table as DataTable } from "./table-features";

const actionColumn =
  "sticky end-0 z-10 w-12 bg-background text-end before:absolute before:inset-0 before:-z-10 before:transition-colors group-hover/row:before:bg-muted/50 group-has-aria-expanded/row:before:bg-muted/50 group-data-[state=selected]/row:before:bg-muted";

export function DataTableGrid<TData extends object>({
  table,
  empty,
  onRowClick,
}: {
  table: DataTable<TData>;
  empty: ReactNode;
  onRowClick?: (item: TData) => void;
}) {
  const rows = table.getRowModel().rows;

  return (
    <div className="overflow-hidden rounded-md border">
      <Table className="min-w-xl">
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="group/row">
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  scope="col"
                  className={cn(
                    header.column.columnDef.meta?.className,
                    header.column.id === "actions" && actionColumn,
                  )}
                >
                  {flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className={cn("group/row", onRowClick && "cursor-pointer")}
              onClick={
                onRowClick &&
                ((event) => {
                  if (
                    event.target instanceof Element &&
                    event.currentTarget.contains(event.target) &&
                    !event.target.closest(
                      "a, button, input, select, textarea, [role='button']",
                    ) &&
                    !window.getSelection()?.toString()
                  ) {
                    onRowClick(row.original);
                  }
                })
              }
              data-state={row.getIsSelected() ? "selected" : undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={cn(
                    cell.column.columnDef.meta?.className,
                    cell.column.id === "actions" && actionColumn,
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!rows.length && (
            <TableRow>
              <TableCell
                className="h-24 text-center"
                colSpan={table.getVisibleLeafColumns().length}
              >
                {empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
