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

export const TOUR_PAGE_REQUEST_MAX_BYTES = 1024 * 1024;

export const TOUR_SINGLETON_BLOCK_KINDS = [
  'about',
  'included',
  'special',
  'full-program',
  'daily-schedule',
  'food',
  'team',
  'location',
  'excluded',
] as const;

export const TOUR_BLOCK_KINDS = [
  ...TOUR_SINGLETON_BLOCK_KINDS,
  'text',
  'image',
  'gallery',
  'image-text',
  'itinerary',
] as const;

export const TOUR_HERO_LAYOUTS = ['mosaic', 'wide'] as const;

export const TOUR_RICH_LINE_STYLES = [
  'paragraph',
  'heading',
  'bullet',
  'number',
] as const;

export const TOUR_BLOCK_VARIANTS = ['', 'left', 'right'] as const;

export const TOUR_LAYOUT_LIMITS = {
  blocks: 40,
  galleryImages: 12,
  richLines: 100,
  runsPerLine: 40,
  runText: 4_000,
  blockText: 20_000,
  link: 2_048,
} as const;
