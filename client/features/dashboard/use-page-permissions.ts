"use client";

import { useMemo } from "react";
import { getPagePermissions } from "./page-permissions";
import { type CatalogTab, type Destination } from "./permissions.generated";

export function usePagePermissions(
  page: Destination,
  permissions: readonly string[],
  tab?: CatalogTab,
) {
  return useMemo(
    () => getPagePermissions(page, permissions, tab),
    [page, permissions, tab],
  );
}
