import { z } from "zod";
import http from "@/lib/http";
import type { OverviewPeriods, OverviewRange } from "./overview-period";

const paymentOverviewSchema = z.object({
  collectedAmount: z.int().nonnegative(),
  refundedAmount: z.int().nonnegative(),
  netAmount: z.int(),
  buckets: z.array(
    z.object({
      start: z.iso.datetime().transform(Date.parse),
      amount: z.int(),
    }),
  ),
});

export type PaymentOverview = z.infer<typeof paymentOverviewSchema>;

const tourRevenueSchema = z.object({
  tours: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        image: z.string(),
        amount: z.int(),
      }),
    )
    .max(5),
});

export async function readTourRevenue(
  locale: string,
  range: OverviewRange,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({
    locale,
    from: new Date(range.start).toISOString(),
    to: new Date(range.end).toISOString(),
  });
  const { payload } = await http.getAuthenticated(
    `/payments/overview/tours?${query}`,
    { signal },
  );

  return tourRevenueSchema.parse(payload).tours;
}

export async function readPaymentOverview(
  range: OverviewRange,
  granularity: OverviewPeriods["granularity"],
  signal: AbortSignal,
) {
  const query = new URLSearchParams({
    from: new Date(range.start).toISOString(),
    to: new Date(range.end).toISOString(),
    granularity,
  });
  const { payload } = await http.getAuthenticated(
    `/payments/overview?${query}`,
    { signal },
  );

  return paymentOverviewSchema.parse(payload);
}
