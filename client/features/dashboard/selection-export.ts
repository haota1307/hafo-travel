import type { Table } from "@/components/shared/data-table/table-features";
import { downloadCsv } from "@/lib/download-csv";

export function selectionExport<T extends object>(
  table: Table<T>,
  selected: T[],
  labels: Record<string, string>,
  fields: Record<string, (row: T) => string>,
  getId?: (row: T) => string,
) {
  const visible = table
    .getVisibleLeafColumns()
    .filter(({ id }) => Object.hasOwn(fields, id));

  function download(name: string) {
    downloadCsv(name, [
      [...(getId ? ["ID"] : []), ...visible.map(({ id }) => labels[id])],
      ...selected.map((row) => [
        ...(getId ? [getId(row)] : []),
        ...visible.map(({ id }) => fields[id](row)),
      ]),
    ]);
    table.resetRowSelection();
  }

  return { download, hasColumns: !!getId || visible.length > 0 };
}
