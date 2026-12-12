import { inOverviewRange, type OverviewRange } from "./overview-period";
import type { OverviewTransaction } from "./overview-data";

export function getOverviewRevenueMetrics(
  transactions: readonly OverviewTransaction[],
  range: OverviewRange,
) {
  let transactionCount = 0;
  let collectedAmount = 0;
  let refundedAmount = 0;

  for (const transaction of transactions) {
    if (
      transaction.status !== "successful" ||
      !inOverviewRange(transaction.occurredAt, range)
    ) {
      continue;
    }

    transactionCount++;

    if (transaction.kind === "payment") {
      collectedAmount += transaction.amount;
    } else {
      refundedAmount += transaction.amount;
    }
  }

  const netRevenue = collectedAmount - refundedAmount;

  return { transactionCount, collectedAmount, refundedAmount, netRevenue };
}
