import { Buffer } from 'node:buffer';

import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

import {
  AUDIT_ACTIONS,
  AUDIT_LIST_SORT_FIELDS,
  AUDIT_MODULES,
  AUDIT_ACTOR_TYPES,
  type AuditAction,
  type AuditListSortField,
} from '@common/constants/audit.constants';
import {
  LIST_SORT_LOCALES,
  LIST_SORT_ORDERS,
  type ListSortLocale,
} from '@common/constants/identity-list-sort.constants';
import type { AuditListSortOptions } from '@common/interfaces/grpc/audit/v1/audit';
import type { AuditTarget } from '@common/schemas/audit-event.schema';

import {
  hasText,
  isAuditAction,
  normalizeAuditTarget,
  parseAuditDate,
} from '@audit/audit-event';

export type AuditListInput = {
  from?: string;
  to?: string;
  action?: string;
  actions?: string[];
  search?: string;
  actorUserId?: string;
  modules?: string[];
  actorTypes?: string[];
  excludeDrafts?: boolean;
  target?: AuditTarget;
  limit?: number;
  page?: number;
  cursor?: string;
  sort?: AuditListSortOptions;
};

type AuditListSort = {
  field: AuditListSortField;
  direction: 1 | -1;
  locale: ListSortLocale;
};

type AuditCursor = {
  occurredAt: Date;
  eventId: string;
};

export type AuditQuery = {
  from?: Date;
  to?: Date;
  action?: AuditAction;
  actions?: AuditAction[];
  search?: string;
  actorUserId?: string;
  scopedActions?: string[];
  actorTypes?: string[];
  target?: AuditTarget;
  limit: number;
  page?: number;
  cursor?: AuditCursor;
  sort?: AuditListSort;
};

export function normalizeAuditQuery(input: AuditListInput): AuditQuery {
  const { action, actions, search, actorUserId, target, page } = input;
  const limit = input.limit ?? 50;
  const from =
    input.from === undefined ? undefined : parseAuditDate(input.from);
  const to = input.to === undefined ? undefined : parseAuditDate(input.to);

  if (
    input.modules?.some(
      (value) => !AUDIT_MODULES.some((key) => key === value),
    ) ||
    input.actorTypes?.some(
      (value) => !AUDIT_ACTOR_TYPES.some((key) => key === value),
    )
  ) {
    throw new BadRequestException('Invalid audit module or actor type');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new BadRequestException('Audit page size must be between 1 and 100');
  }
  if (action !== undefined && !isAuditAction(action)) {
    throw new BadRequestException('Invalid audit action');
  }
  if (
    actions?.length &&
    (action !== undefined || !actions.every(isAuditAction))
  ) {
    throw new BadRequestException('Invalid audit actions');
  }
  if (search !== undefined && search.length > 100) {
    throw new BadRequestException(
      'Audit search must contain at most 100 characters',
    );
  }
  if (
    page !== undefined &&
    (!Number.isInteger(page) ||
      page < 1 ||
      page > 0xffffffff ||
      input.cursor !== undefined)
  ) {
    throw new BadRequestException('Invalid audit page');
  }
  if (input.sort && page === undefined) {
    throw new BadRequestException('Audit sorting requires a page number');
  }
  if (actorUserId !== undefined && !hasText(actorUserId)) {
    throw new BadRequestException('Invalid audit actor');
  }
  if (from && to && from >= to) {
    throw new BadRequestException('Audit date range must have from before to');
  }

  const searchText = search?.trim();

  return {
    from,
    to,
    action,
    ...(actions?.length && { actions: actions.filter(isAuditAction) }),
    ...(searchText && { search: searchText }),
    ...(page !== undefined && { page }),
    actorUserId,
    scopedActions: resolveScopedActions(input),
    ...(input.actorTypes?.length && { actorTypes: input.actorTypes }),
    target: target && normalizeAuditTarget(target),
    limit,
    cursor: input.cursor === undefined ? undefined : decodeCursor(input.cursor),
    ...(input.sort && { sort: normalizeAuditSort(input.sort) }),
  };
}

function resolveScopedActions({ modules, excludeDrafts }: AuditListInput) {
  if (!modules?.length && !excludeDrafts) {
    return undefined;
  }

  return Object.entries(AUDIT_ACTIONS)
    .filter(
      ([, entry]) =>
        (!modules?.length || modules.includes(entry.module)) &&
        !(excludeDrafts && entry.draft),
    )
    .map(([action]) => action);
}

function normalizeAuditSort({
  sortBy,
  sortOrder = 'asc',
  locale = 'vi',
}: AuditListSortOptions): AuditListSort {
  const field = AUDIT_LIST_SORT_FIELDS.find((value) => value === sortBy);
  const order = LIST_SORT_ORDERS.find((value) => value === sortOrder);
  const sortLocale = LIST_SORT_LOCALES.find((value) => value === locale);

  if (!field || !order || !sortLocale) {
    throw new BadRequestException('Invalid audit sort options');
  }

  return { field, direction: order === 'desc' ? -1 : 1, locale: sortLocale };
}

export function encodeAuditCursor({
  occurredAt,
  eventId,
}: AuditCursor): string {
  return Buffer.from(`${occurredAt.toISOString()}|${eventId}`).toString(
    'base64url',
  );
}

function decodeCursor(cursor: string): AuditCursor {
  if (cursor.length > 100) {
    throw new BadRequestException('Invalid audit cursor');
  }

  const parts = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const [iso, eventId] = parts;

  if (parts.length !== 2 || !eventId || !isUUID(eventId)) {
    throw new BadRequestException('Invalid audit cursor');
  }

  const position = { occurredAt: parseAuditDate(iso), eventId };

  if (encodeAuditCursor(position) !== cursor) {
    throw new BadRequestException('Invalid audit cursor');
  }

  return position;
}
