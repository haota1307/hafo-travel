export const REFUND_METHODS = ['cash', 'transfer'] as const;

export const REFUND_STATUSES = ['active', 'voided'] as const;

export const REFUND_SORT_FIELDS = [
  'code',
  'bookingCode',
  'amount',
  'method',
  'reason',
  'status',
  'occurredAt',
  'createdBy',
  'bankReference',
  'createdAt',
] as const;

export const REFUND_BANK_REFERENCE_MAX_LENGTH = 255;

export const REFUND_REASONS = [
  'booking_cancelled',
  'departure_changed',
  'booking_adjusted',
  'overpayment',
  'other',
] as const;
