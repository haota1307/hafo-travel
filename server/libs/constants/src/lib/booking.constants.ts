export const BOOKING_SORT_FIELDS = [
  'code',
  'name',
  'tourTitle',
  'departureDate',
  'guests',
  'totalVnd',
  'status',
  'createdAt',
  'holdExpiresAt',
  'createdBy',
] as const;

export type BookingSortField = (typeof BOOKING_SORT_FIELDS)[number];
