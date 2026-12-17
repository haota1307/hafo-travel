import { randomUUID } from 'node:crypto';

import type { EntityManager } from 'typeorm';

import { auditFields } from '@common/audit-delivery/fields';
import { enqueueAuditEvent } from '@common/audit-delivery/postgres';
import type { AuditAction } from '@common/constants/audit.constants';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';
import type { PaymentEntity } from '@common/entities/payment.entity';

export function enqueuePaymentAudit(
  transaction: EntityManager,
  payment: PaymentEntity,
  action: Extract<AuditAction, `payment.${string}`>,
  processId: string,
  fields: AuditField[],
  actorUserId?: string,
) {
  return enqueueAuditEvent(transaction, {
    ...paymentAuditEvent(action, processId, fields, actorUserId),
    occurredAt: (action === 'payment.create'
      ? payment.createdAt
      : new Date()
    ).toISOString(),
    target: { type: 'payment', id: payment.id, code: payment.paymentCode },
  });
}

export function enqueueTransactionAudit(
  transaction: EntityManager,
  transactionId: string,
  action: Extract<AuditAction, `transaction.${string}`>,
  processId: string,
  fields: AuditField[],
  actorUserId?: string,
) {
  return enqueueAuditEvent(transaction, {
    ...paymentAuditEvent(action, processId, fields, actorUserId),
    occurredAt: new Date().toISOString(),
    target: { type: 'transaction', id: transactionId },
  });
}

function paymentAuditEvent(
  action: Extract<AuditAction, `payment.${string}` | `transaction.${string}`>,
  processId: string,
  fields: AuditField[],
  actorUserId?: string,
) {
  return {
    eventId: randomUUID(),
    schemaVersion: 1,
    source: 'payment',
    processId,
    action,
    actor: actorUserId
      ? { type: 'staff', userId: actorUserId }
      : { type: 'system' },
    changes: { details: { fields: auditFields(action, fields) } },
  };
}
