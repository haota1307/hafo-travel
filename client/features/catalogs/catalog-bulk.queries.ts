"use client";

import { useMutation } from "@tanstack/react-query";

export type CatalogItem = {
  id: string;
  active: boolean;
  usageCount: number;
  isDefault?: boolean;
};

export type CatalogAction = "activate" | "deactivate" | "delete";

export type CatalogSelection = {
  action: CatalogAction;
  ids: string[];
  confirmedAges: Map<string, string>;
};

export function canApplyAction(item: CatalogItem, action: CatalogAction) {
  if (item.isDefault) {
    return false;
  }

  return action === "delete"
    ? item.usageCount === 0
    : item.active !== (action === "activate");
}

export function useCatalogBulkMutation<T extends CatalogItem>({
  list,
  setActive,
  remove,
  refresh,
}: {
  list: (signal: AbortSignal) => Promise<T[]>;
  setActive: (
    item: T,
    active: boolean,
    confirmedAges?: string,
  ) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  refresh: () => Promise<unknown>;
}) {
  return useMutation({
    mutationFn: async ({ action, ids, confirmedAges }: CatalogSelection) => {
      const latest = await list(new AbortController().signal);
      const items = new Map(latest.map((item) => [item.id, item]));
      const updated: string[] = [];

      for (const id of ids) {
        const item = items.get(id);

        if (!item || !canApplyAction(item, action)) {
          continue;
        }

        try {
          if (action === "delete") {
            await remove(id);
          } else {
            await setActive(item, action === "activate", confirmedAges.get(id));
          }

          updated.push(id);
        } catch {
          continue;
        }
      }

      return updated;
    },
    onSettled: refresh,
  });
}
