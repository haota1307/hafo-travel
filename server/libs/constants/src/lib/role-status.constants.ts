export const ROLE_STATUSES = ['active', 'disabled'] as const;

export type RoleStatus = (typeof ROLE_STATUSES)[number];

export const ROLE_STATUS_UPDATE_LIMIT = 100;
