export const MAX_ONLINE_BOOKING_GUESTS = 10;

export const TOUR_REVIEW_LIMITS = {
  minRating: 1,
  maxRating: 5,
  maxImages: 5,
  maxCommentLength: 2000,
} as const;

export const TOUR_REVIEW_SORT_FIELDS = [
  'tourTitle',
  'createdAt',
  'rating',
] as const;

export const TOUR_REVIEW_STATUSES = [
  'public',
  'suspended',
  'hidden',
  'pending_review',
] as const;

export const TOUR_REVIEW_MODERATION_ACTIONS = ['hide', 'restore'] as const;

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

export const BOOKING_REFUND_STATUSES = [
  'not_refunded',
  'partially_refunded',
  'fully_refunded',
] as const;

export const CUSTOMER_BOOKING_CANCELLATION_REASONS = [
  'customer_requested',
  'duplicate',
  'other',
] as const;
