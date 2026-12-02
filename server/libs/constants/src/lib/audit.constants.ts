export const AUDIT_ACTION_TARGETS = {
  'role.create': 'role',
  'role.update': 'role',
  'role.delete': 'role',
  'user.create': 'user',
  'user.assign_roles': 'user',
  'user.update': 'user',
  'user.lock': 'user',
  'user.unlock': 'user',
  'user.delete': 'user',
} as const;

export type AuditAction = keyof typeof AUDIT_ACTION_TARGETS;

export const AUDIT_LIST_SORT_FIELDS = [
  'action',
  'target',
  'actor',
  'time',
] as const;

export type AuditListSortField = (typeof AUDIT_LIST_SORT_FIELDS)[number];
