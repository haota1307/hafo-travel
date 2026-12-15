export const TRANSACTION_STATUSES = [
  'MATCHED',
  'RECONCILIATION_REQUIRED',
  'RECONCILED',
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
