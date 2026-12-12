export const CONTENT_LOCALES = ['vi', 'en'] as const;

export const CONTENT_KINDS = ['builtin', 'page'] as const;

export const CONTENT_STATUSES = ['missing', 'draft', 'published'] as const;

export const CONTENT_SORT_FIELDS = [
  'title',
  'path',
  'ownerName',
  ...CONTENT_LOCALES,
] as const;

export const CONTENT_LIST_LIMITS = {
  page: 1_000_000,
  limit: 100,
  search: 100,
  owners: 100,
  ownerId: 120,
} as const;
