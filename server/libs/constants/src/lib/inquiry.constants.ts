export const INQUIRY_BULK_LIMIT = 100;

export const INQUIRY_STATUSES = ['new', 'working', 'closed'] as const;

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_QUEUES = ['unassigned', 'follow-up'] as const;

export type InquiryQueue = (typeof INQUIRY_QUEUES)[number];

export const INQUIRY_SORT_FIELDS = [
  'name',
  'retreatSlug',
  'ownerName',
  'createdAt',
  'status',
] as const;

export type InquirySortField = (typeof INQUIRY_SORT_FIELDS)[number];

export const INQUIRY_UNASSIGNED_OWNER = '__unassigned__';

export const INQUIRY_TRAVELER_COUNT_MAX = 0x7fffffff;

export const DEPARTURE_UNAVAILABLE = 'DEPARTURE_UNAVAILABLE';
