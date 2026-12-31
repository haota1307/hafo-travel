import { Checkbox } from "@/components/ui/checkbox";
import type { ColumnDef } from "./table-features";

export function createSelectionColumn<TData extends object>(
  selectAllLabel: string,
  getRowLabel: (row: TData) => string,
): ColumnDef<TData> {
  return {
    id: "select",
    enableHiding: false,
    enableSorting: false,
    meta: { className: "w-8" },
    header: ({ table }) => (
      <Checkbox
        className="rounded-full shadow-xs"
        disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
        checked={table.getIsAllPageRowsSelected()}
        indeterminate={
          table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(value)}
        aria-label={selectAllLabel}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        className="rounded-full shadow-xs"
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(value) => row.toggleSelected(value)}
        aria-label={getRowLabel(row.original)}
      />
    ),
  };
}
