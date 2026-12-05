export const TOUR_STATUSES = ['draft', 'published'] as const;

export type TourStatus = (typeof TOUR_STATUSES)[number];

export const TOUR_SORT_FIELDS = [
  'title',
  'locationLabel',
  'durationDays',
  'vi',
  'en',
] as const;

export type TourSortField = (typeof TOUR_SORT_FIELDS)[number];

export const TOUR_BULK_DELETE_LIMIT = 100;
