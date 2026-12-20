export const BOOKING_SORT_FIELDS = [
  'code',
  'name',
  'tourTitle',
  'departureDate',
  'guests',
  'totalVnd',
  'status',
  'paymentStatus',
  'createdAt',
  'holdExpiresAt',
  'createdBy',
] as const;

export type BookingSortField = (typeof BOOKING_SORT_FIELDS)[number];

export const BOOKING_PAYMENT_STATUSES = [
  'unpaid',
  'partial',
  'paid',
  'overpaid',
  'not_required',
] as const;
