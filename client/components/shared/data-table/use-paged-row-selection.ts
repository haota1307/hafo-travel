"use client";

import { useState } from "react";
import type { RowSelectionState, Updater } from "@tanstack/react-table";

export function usePagedRowSelection<T>(
  page: T[],
  getId: (row: T) => string,
  filterKey: string,
) {
  const [selection, setSelection] = useState(() => ({
    filterKey,
    rows: new Map<string, T>(),
  }));

  if (selection.filterKey !== filterKey) {
    setSelection({ filterKey, rows: new Map() });
  }

  const pageById = new Map(page.map((row) => [getId(row), row]));
  const selected = [...selection.rows.values()].map(
    (row) => pageById.get(getId(row)) ?? row,
  );
  const state: RowSelectionState = Object.fromEntries(
    selected.map((row) => [getId(row), true]),
  );

  function onChange(update: Updater<RowSelectionState>) {
    setSelection((previous) => {
      const current: RowSelectionState = Object.fromEntries(
        [...previous.rows.keys()].map((id) => [id, true]),
      );
      const next = typeof update === "function" ? update(current) : update;
      const rows = new Map<string, T>();

      for (const [id, checked] of Object.entries(next)) {
        const row = pageById.get(id) ?? previous.rows.get(id);

        if (checked && row !== undefined) {
          rows.set(id, row);
        }
      }

      return { filterKey: previous.filterKey, rows };
    });
  }

  return { selected, rowSelection: { state, onChange } };
}
