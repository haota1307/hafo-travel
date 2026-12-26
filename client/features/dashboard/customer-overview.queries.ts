"use client";

import { useQuery } from "@tanstack/react-query";
import { readCustomerOverview } from "./customer-overview.api";
import type { OverviewPeriods } from "./overview-period";

export type CustomerOverviewReader = { actorId: string; roleId: string };

export function useCustomerOverview(
  reader: CustomerOverviewReader | null,
  periods: OverviewPeriods,
) {
  return useQuery({
    queryKey: ["overview", "customers", reader, periods],
    queryFn: ({ signal }) => readCustomerOverview(periods, signal),
    enabled: Boolean(reader),
    retry: false,
    staleTime: 0,
  });
}
