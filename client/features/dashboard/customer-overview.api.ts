import { z } from "zod";
import http from "@/lib/http";
import type { OverviewPeriods } from "./overview-period";

const customerOverviewSchema = z.object({
  current: z.int().nonnegative(),
  previous: z.int().nonnegative(),
  buckets: z.array(
    z.object({
      start: z.iso.datetime().transform(Date.parse),
      count: z.int().nonnegative(),
    }),
  ),
});

export type CustomerOverview = z.infer<typeof customerOverviewSchema>;

export async function readCustomerOverview(
  { current, previous, granularity }: OverviewPeriods,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({
    from: new Date(current.start).toISOString(),
    to: new Date(current.end).toISOString(),
    previousFrom: new Date(previous.start).toISOString(),
    previousTo: new Date(previous.end).toISOString(),
    granularity,
  });
  const { payload } = await http.getAuthenticated(
    `/user/customers/overview?${query}`,
    { signal },
  );

  return customerOverviewSchema.parse(payload);
}
