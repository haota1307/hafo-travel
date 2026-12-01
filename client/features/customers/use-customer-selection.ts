"use client";

import { useState } from "react";
import type { RowSelectionState, Updater } from "@tanstack/react-table";

import type { CustomerAccount } from "./customers.schema";

export function useCustomerSelection(
  page: CustomerAccount[],
  filterKey: string,
) {
  const [selection, setSelection] = useState(() => ({
    filterKey,
    rows: new Map<string, CustomerAccount>(),
  }));

  if (selection.filterKey !== filterKey) {
    setSelection({ filterKey, rows: new Map() });
  }

  const pageById = new Map(page.map((row) => [row.userId, row]));
  const selected = [...selection.rows.values()].map(
    (row) => pageById.get(row.userId) ?? row,
  );
  const state: RowSelectionState = Object.fromEntries(
    selected.map((row) => [row.userId, true]),
  );

  function onChange(update: Updater<RowSelectionState>) {
    setSelection((previous) => {
      const current: RowSelectionState = Object.fromEntries(
        [...previous.rows.keys()].map((id) => [id, true]),
      );
      const next = typeof update === "function" ? update(current) : update;
      const rows = new Map<string, CustomerAccount>();

      for (const [id, checked] of Object.entries(next)) {
        const account = pageById.get(id) ?? previous.rows.get(id);

        if (checked && account) {
          rows.set(id, account);
        }
      }

      return { filterKey: previous.filterKey, rows };
    });
  }

  return { selected, rowSelection: { state, onChange } };
}
