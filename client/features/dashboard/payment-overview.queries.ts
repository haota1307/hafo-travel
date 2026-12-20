"use client";

import { useQuery } from "@tanstack/react-query";
import type { PaymentReader } from "@/features/payments/payments.queries";
import type { OverviewPeriods, OverviewRange } from "./overview-period";
import { readPaymentOverview, readTourRevenue } from "./payment-overview.api";

export function useTourRevenue(
  reader: PaymentReader | null,
  locale: string,
  range: OverviewRange,
) {
  return useQuery({
    queryKey: ["overview", "tour-revenue", reader, locale, range],
    queryFn: ({ signal }) => readTourRevenue(locale, range, signal),
    enabled: Boolean(reader),
    retry: false,
    staleTime: 0,
  });
}

export function usePaymentOverview(
  reader: PaymentReader | null,
  periods: OverviewPeriods,
) {
  return useQuery({
    queryKey: ["overview", "payments", reader, periods],
    queryFn: async ({ signal }) => {
      const [current, previous] = await Promise.all([
        readPaymentOverview(periods.current, periods.granularity, signal),
        readPaymentOverview(periods.previous, periods.granularity, signal),
      ]);

      return { current, previous };
    },
    enabled: Boolean(reader),
    retry: false,
    staleTime: 0,
  });
}
