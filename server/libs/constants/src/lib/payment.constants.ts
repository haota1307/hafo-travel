export const PAYMENT_TYPES = ['full', 'deposit', 'supplement'] as const;

export const PAYMENT_METHODS = ['transfer', 'cash'] as const;

export const PAYMENT_STATUSES = [
  'PENDING',
  'SUCCEEDED',
  'EXPIRED',
  'CANCELLED',
] as const;

export const PAYMENT_SORT_FIELDS = [
  'paymentCode',
  'customerName',
  'paymentType',
  'method',
  'amount',
  'createdAt',
  'status',
  'expiresAt',
  'paidAt',
  'createdBy',
] as const;

export const TRANSACTION_SORT_FIELDS = [
  'transactionId',
  'paymentCode',
  'customerName',
  'method',
  'amount',
  'occurredAt',
  'status',
  'bankCode',
  'referenceCode',
  'collectedBy',
] as const;

export const TRANSACTION_STATUSES = [
  'MATCHED',
  'RECONCILIATION_REQUIRED',
  'RECONCILED',
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
