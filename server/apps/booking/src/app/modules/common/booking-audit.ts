import { randomUUID } from 'node:crypto';

import type { EntityManager } from 'typeorm';

import { getProcessId } from '@common/utils/string.util';
import { auditFields } from '@common/audit-delivery/fields';
import { enqueueAuditEvent } from '@common/audit-delivery/postgres';
import {
  AUDIT_ACTIONS,
  type AuditAction,
} from '@common/constants/audit.constants';
import type {
  AuditField,
  AuditTarget,
} from '@common/interfaces/grpc/audit/v1/audit';

export type BookingAuditContext = {
  processId: string;
  occurredAt?: Date;
  actor:
    | { type: 'staff' | 'customer'; userId: string }
    | { type: 'guest' | 'system' };
};

export function staffBookingAudit(
  userId: string,
  occurredAt: Date,
  processId = getProcessId(),
): BookingAuditContext & { occurredAt: Date } {
  return { actor: { type: 'staff', userId }, occurredAt, processId };
}

export function recordBookingAudit(
  manager: EntityManager,
  context: BookingAuditContext,
  action: AuditAction,
  target: Omit<AuditTarget, 'type'>,
  fields: AuditField[] = [],
) {
  return enqueueAuditEvent(manager, {
    eventId: randomUUID(),
    schemaVersion: 1,
    source: 'booking',
    occurredAt: (context.occurredAt ?? new Date()).toISOString(),
    actor: context.actor,
    processId: context.processId,
    action,
    target: { type: AUDIT_ACTIONS[action].target, ...target },
    changes: { details: { fields: auditFields(action, fields) } },
  });
}
