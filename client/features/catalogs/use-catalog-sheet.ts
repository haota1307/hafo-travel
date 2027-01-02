"use client";

import { useState } from "react";
import type { CatalogItem } from "./catalog-bulk.queries";

export type CatalogRowAction = "view" | "edit" | "delete";

export function useCatalogSheet<T extends CatalogItem>(rows: T[]) {
  const [sheet, setSheet] = useState<{ id?: string; editing: boolean }>();
  const [deleting, setDeleting] = useState<T>();
  const selected = rows.find((item) => item.id === sheet?.id);

  function act(action: CatalogRowAction, item: T) {
    if (action === "delete") {
      setDeleting(item);

      return;
    }

    setSheet({ id: item.id, editing: action === "edit" });
  }

  function setEditing(editing: boolean) {
    setSheet((current) => current && { ...current, editing });
  }

  function close() {
    setSheet(undefined);
  }

  function cancelDelete() {
    setDeleting(undefined);
  }

  return {
    sheet,
    selected,
    deleting,
    act,
    create: () => setSheet({ editing: true }),
    setEditing,
    close,
    cancelDelete,
  };
}
