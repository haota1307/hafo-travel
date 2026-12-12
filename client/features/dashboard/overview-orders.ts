import { inOverviewRange, type OverviewRange } from "./overview-period";
import type { OverviewOrder, OverviewOrderStatus } from "./overview-data";

export function getOverviewOrderMetrics(
  orders: readonly OverviewOrder[],
  range: OverviewRange,
) {
  const statuses: Record<OverviewOrderStatus, number> = {
    confirmed: 0,
    pending: 0,
    cancelled: 0,
  };
  let orderCount = 0;
  let guestCount = 0;

  for (const order of orders) {
    if (!inOverviewRange(order.createdAt, range)) {
      continue;
    }

    orderCount++;
    statuses[order.status]++;

    if (order.status === "confirmed") {
      guestCount += order.guestCount;
    }
  }

  return { orderCount, guestCount, statuses };
}
