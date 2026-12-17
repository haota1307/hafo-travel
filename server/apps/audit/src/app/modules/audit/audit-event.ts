import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { Types } from 'mongoose';

import {
  type AuditAction,
  AUDIT_ACTION_TARGETS,
  AUDIT_ACTOR_TYPES,
  AUDIT_ACTIONS,
} from '@common/constants/audit.constants';
import { ACCOUNT_STATUSES } from '@common/constants/identity-list-sort.constants';
import { ROLE_STATUSES } from '@common/constants/role-status.constants';
import type {
  AuditActor,
  AuditChanges,
  AuditDisplayNames,
  AuditEventData,
  AuditTarget,
  RoleReference,
  RoleSnapshot,
  RoleUpdate,
  TextChange,
  UserStatusChange,
  UserUpdate,
} from '@common/schemas/audit-event.schema';

import { auditFields, isAuditIdentifier } from '@common/audit-delivery/fields';

const displayNameFields = [
  'displayName',
  'displayNameVi',
  'displayNameEn',
] as const;
const unlockedStatuses = ['pending', 'active'];

export type AuditEventInput = {
  eventId: string;
  schemaVersion: number;
  source: string;
  occurredAt: string;
  actor?: AuditActor;
  action: string;
  target?: AuditTarget;
  changes?: AuditChanges;
  processId: string;
};

export function isAuditAction(value: string): value is AuditAction {
  return Object.hasOwn(AUDIT_ACTION_TARGETS, value);
}

export function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function parseAuditDate(value: string): Date {
  const parts =
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(?:Z|\+00:00)$/.exec(
      value,
    );

  if (!parts) {
    throw new BadRequestException('Expected an ISO 8601 UTC date');
  }

  const iso = `${parts[1]}.${(parts[2] ?? '').padEnd(3, '0')}Z`;
  const date = new Date(iso);

  if (!Number.isFinite(date.getTime()) || date.toISOString() !== iso) {
    throw new BadRequestException('Invalid audit date');
  }

  return date;
}

export function normalizeAuditTarget(target: AuditTarget): AuditTarget {
  if (
    !isAuditIdentifier(target.id) ||
    !Object.values(AUDIT_ACTION_TARGETS).includes(target.type)
  ) {
    throw new BadRequestException('Invalid audit target');
  }

  if (target.type === 'role' && !Types.ObjectId.isValid(target.id)) {
    throw new BadRequestException('Invalid audit role identifier');
  }

  return {
    type: target.type,
    id: target.type === 'role' ? target.id.toLowerCase() : target.id,
  };
}

export function normalizeAuditEvent(event?: AuditEventInput): AuditEventData {
  if (
    !event ||
    !isUUID(event.eventId) ||
    event.schemaVersion !== 1 ||
    !isAuditAction(event.action) ||
    event.source !== AUDIT_ACTIONS[event.action].source ||
    !event.actor ||
    !hasText(event.processId)
  ) {
    throw new BadRequestException('Invalid audit event');
  }

  if (
    !event.target ||
    event.target.type !== AUDIT_ACTION_TARGETS[event.action]
  ) {
    throw new BadRequestException('Audit target does not match action');
  }

  const { type, userId } = event.actor;
  const anonymous = type === 'guest' || type === 'system';
  const legacy = !AUDIT_ACTIONS[event.action].fields;

  if (
    (type === undefined
      ? !legacy
      : type === 'unclassified' ||
        !AUDIT_ACTOR_TYPES.some((value) => value === type)) ||
    (anonymous ? legacy || userId !== undefined : !isAuditIdentifier(userId))
  ) {
    throw new BadRequestException('Invalid audit actor');
  }

  const displayName = normalizeDisplayName(event.actor.displayName);
  const code = event.target.code;

  if (code !== undefined && !isAuditIdentifier(code)) {
    throw new BadRequestException('Invalid audit target code');
  }

  const normalized: AuditEventData = {
    eventId: event.eventId.toLowerCase(),
    schemaVersion: event.schemaVersion,
    source: event.source,
    occurredAt: parseAuditDate(event.occurredAt),
    actor: {
      ...(type && { type }),
      ...(userId && { userId }),
      ...(displayName && { displayName }),
    },
    action: event.action,
    target: {
      ...normalizeAuditTarget(event.target),
      ...(code && { code }),
      ...normalizeDisplayNames(event.target),
    },
    changes: normalizeChanges(event.action, event.changes),
    processId: event.processId,
  };

  rejectUnknownFields(event, normalized);

  return normalized;
}

function rejectUnknownFields(input: unknown, normalized: unknown): void {
  if (!input || typeof input !== 'object') {
    return;
  }

  if (!normalized || typeof normalized !== 'object') {
    throw new BadRequestException('Invalid audit field');
  }

  if (Array.isArray(input) && Array.isArray(normalized)) {
    input.forEach((value, index) =>
      rejectUnknownFields(value, normalized[index]),
    );

    return;
  }

  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) {
      continue;
    }
    if (!Object.hasOwn(normalized, key)) {
      throw new BadRequestException('Unexpected audit field');
    }

    rejectUnknownFields(value, Reflect.get(normalized, key));
  }
}

function normalizeChanges(action: AuditAction, changes?: AuditChanges) {
  if (
    !changes ||
    Object.values(changes).filter((change) => change != null).length !== 1
  ) {
    throw new BadRequestException('Expected one set of audit changes');
  }

  if (AUDIT_ACTIONS[action].fields) {
    if (!changes.details) {
      throw new BadRequestException('Missing audit details');
    }

    return { details: { fields: auditFields(action, changes.details.fields) } };
  }

  switch (action) {
    case 'role.create':
      return { roleCreated: normalizeRoleSnapshot(changes.roleCreated) };
    case 'role.update':
      return { roleUpdated: normalizeRoleUpdate(changes.roleUpdated) };
    case 'role.delete':
      return { roleDeleted: normalizeRoleSnapshot(changes.roleDeleted) };
    case 'user.create':
      return { userCreated: normalizeRoleReference(changes.userCreated) };
    case 'user.assign_roles': {
      const priorRole = changes.userRolesAssigned?.before;
      const before =
        priorRole === undefined ? undefined : normalizeRoleReference(priorRole);
      const after = normalizeRoleReference(changes.userRolesAssigned?.after);

      if (before?.id === after.id) {
        throw new BadRequestException('Expected a different assigned role');
      }

      return { userRolesAssigned: { ...(before && { before }), after } };
    }
    case 'user.update':
      return { userUpdated: normalizeUserUpdate(changes.userUpdated) };
    case 'user.lock':
    case 'user.unlock':
    case 'user.delete':
      return {
        userStatusChanged: normalizeStatusChange(
          action,
          changes.userStatusChanged,
        ),
      };
    default:
      throw new BadRequestException('Unsupported audit changes');
  }
}

function normalizeRoleSnapshot(snapshot?: RoleSnapshot): RoleSnapshot {
  if (
    !hasText(snapshot?.name) ||
    (snapshot.description !== undefined &&
      typeof snapshot.description !== 'string')
  ) {
    throw new BadRequestException('Invalid audit role snapshot');
  }

  return {
    name: snapshot.name,
    description: snapshot.description ?? '',
    permissions: normalizePermissions(snapshot.permissions),
    ...normalizeDisplayNames(snapshot),
  };
}

function normalizeRoleReference(role?: RoleReference): RoleReference {
  if (
    !hasText(role?.name) ||
    !hasText(role.id) ||
    !Types.ObjectId.isValid(role.id)
  ) {
    throw new BadRequestException('Invalid audit role reference');
  }

  return {
    id: role.id.toLowerCase(),
    name: role.name,
    ...normalizeDisplayNames(role),
  };
}

function normalizeRoleUpdate(update?: RoleUpdate): RoleUpdate {
  if (!update) {
    throw new BadRequestException('Expected a changed role field');
  }

  const normalized: RoleUpdate = {};

  if (update.status) {
    const { before, after } = update.status;

    if (
      !ROLE_STATUSES.some((status) => status === before) ||
      !ROLE_STATUSES.some((status) => status === after)
    ) {
      throw new BadRequestException('Invalid audit role status change');
    }

    normalized.status = normalizeTextChange(update.status);
  }

  if (update.name) {
    if (!hasText(update.name.before) || !hasText(update.name.after)) {
      throw new BadRequestException('Invalid audit role name change');
    }

    normalized.name = normalizeTextChange(update.name);
  }

  if (update.description) {
    normalized.description = normalizeTextChange(update.description);
  }

  if (update.permissions) {
    const added = normalizePermissions(update.permissions.added);
    const removed = normalizePermissions(update.permissions.removed);

    if (
      added.length + removed.length === 0 ||
      added.some((permission) => removed.includes(permission))
    ) {
      throw new BadRequestException('Invalid audit permission change');
    }

    normalized.permissions = { added, removed };
  }

  for (const field of displayNameFields) {
    const change = update[field];

    if (change !== undefined) {
      normalized[field] = normalizeDisplayNameChange(change);
    }
  }

  if (Object.keys(normalized).length === 0) {
    throw new BadRequestException('Expected a changed role field');
  }

  return normalized;
}

function normalizeUserUpdate(update?: UserUpdate): UserUpdate {
  if (!update) {
    throw new BadRequestException('Expected a changed account field');
  }

  const normalized: UserUpdate = {};

  for (const field of ['fullName', 'firstName', 'lastName'] as const) {
    const change = update[field];

    if (change !== undefined) {
      if (!hasText(change?.after)) {
        throw new BadRequestException('Invalid audit account name');
      }

      normalized[field] = normalizeTextChange(change);
    }
  }

  for (const field of [
    'avatarChanged',
    'birthDateChanged',
    'phoneNumberChanged',
    'addressChanged',
    'supportStaffChanged',
  ] as const) {
    if (update[field] === true) {
      normalized[field] = true;
    }
  }

  if (update.supportStaff) {
    const change = normalizeDisplayNameChange(update.supportStaff);

    if (
      [change.before, change.after].some(
        (value) => value !== undefined && !isAuditIdentifier(value),
      )
    ) {
      throw new BadRequestException('Invalid staff identifier');
    }

    normalized.supportStaff = change;
  }

  if (!Object.keys(normalized).length) {
    throw new BadRequestException('Expected a changed account field');
  }

  return normalized;
}

function normalizeStatusChange(
  action: 'user.lock' | 'user.unlock' | 'user.delete',
  change?: UserStatusChange,
): UserStatusChange {
  if (!change) {
    throw new BadRequestException('Expected a changed account status');
  }

  const { before, after } = change;
  const valid = {
    'user.lock': unlockedStatuses.includes(before) && after === 'locked',
    'user.unlock': before === 'locked' && unlockedStatuses.includes(after),
    'user.delete':
      ACCOUNT_STATUSES.some((status) => status === before) &&
      after === 'deleted',
  }[action];

  if (!valid) {
    throw new BadRequestException('Invalid audit account status change');
  }

  return { before, after };
}

function normalizeDisplayNames(input: AuditDisplayNames): AuditDisplayNames {
  const normalized: AuditDisplayNames = {};

  for (const field of displayNameFields) {
    const value = normalizeDisplayName(input[field]);

    if (value !== undefined) {
      normalized[field] = value;
    }
  }

  return normalized;
}

function normalizeDisplayName(value?: string) {
  if (value !== undefined && !hasText(value)) {
    throw new BadRequestException('Invalid audit display name');
  }

  return value;
}

function normalizeDisplayNameChange(change: TextChange): TextChange {
  const before = normalizeDisplayName(change?.before);
  const after = normalizeDisplayName(change?.after);

  if (before === after) {
    throw new BadRequestException('Expected a changed audit display name');
  }

  return { ...(before && { before }), ...(after && { after }) };
}

function normalizeTextChange({ before, after }: TextChange): TextChange {
  if (
    typeof before !== 'string' ||
    typeof after !== 'string' ||
    before === after
  ) {
    throw new BadRequestException('Invalid audit text change');
  }

  return { before, after };
}

function normalizePermissions(permissions: string[]): string[] {
  if (!Array.isArray(permissions) || !permissions.every(hasText)) {
    throw new BadRequestException('Invalid audit permissions');
  }

  return [...new Set(permissions)].sort();
}
