"use client";

import { useMemo } from "react";
import { getPagePermissions } from "./page-permissions";
import type { Destination } from "./permissions.generated";

export function usePagePermissions(
  page: Destination,
  permissions: readonly string[],
) {
  return useMemo(
    () => getPagePermissions(page, permissions),
    [page, permissions],
  );
}
