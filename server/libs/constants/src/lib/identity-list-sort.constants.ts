export const ROLE_LIST_SORT_FIELDS = [
  'name',
  'code',
  'scope',
  'members',
] as const;

export const CUSTOMER_LIST_SORT_FIELDS = [
  'name',
  'email',
  'status',
  'createdAt',
] as const;

export const ACCOUNT_STATUSES = ['pending', 'active', 'locked'] as const;

export const ACCOUNT_BATCH_LIMIT = 100;

export const ACCOUNT_ID_PATTERN = /^[a-z\d_-]{1,128}$/i;

export const INTERNAL_USER_LIST_SORT_FIELDS = [
  'name',
  'email',
  'role',
  'status',
] as const;

export const LIST_SORT_ORDERS = ['asc', 'desc'] as const;

export const LIST_SORT_LOCALES = ['vi', 'en'] as const;

export type ListSortLocale = (typeof LIST_SORT_LOCALES)[number];
