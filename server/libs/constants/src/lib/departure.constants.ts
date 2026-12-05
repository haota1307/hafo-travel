export const DEPARTURE_STATUSES = ['open', 'closed'] as const;

export type DepartureStatus = (typeof DEPARTURE_STATUSES)[number];

export const DEPARTURE_SORT_FIELDS = [
  'tourTitle',
  'departureDate',
  'capacity',
  'priceVnd',
  'status',
] as const;

export type DepartureSortField = (typeof DEPARTURE_SORT_FIELDS)[number];

export const DEPARTURE_BULK_UPDATE_LIMIT = 100;
