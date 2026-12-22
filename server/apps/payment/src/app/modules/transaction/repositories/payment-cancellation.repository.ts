import { In, type DataSource, type EntityManager } from 'typeorm';

import type { PaymentCancellation } from '@common/interfaces/grpc/payment/v1/payment';
import type {
  PaymentCancelledDto,
  PaymentCancelledV2Dto,
} from '@common/interfaces/kafka/payment-events.dto';
import { getProcessId } from '@common/utils/string.util';
import { PaymentEntity } from '@common/entities/payment.entity';

import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import type { PaymentEvents } from '@payment/transaction/payment-events';
import { enqueuePaymentAudit } from '@payment/transaction/repositories/payment-audit.repository';
import { recordPaymentChange } from '@payment/transaction/repositories/payment-history.repository';
import {
  enqueuePaymentEvent,
  enqueuePaymentEvents,
} from '@payment/transaction/repositories/payment-outbox.repository';

type CancellationReason =
  | PaymentCancelledDto['reason']
  | Exclude<PaymentCancelledV2Dto['reason'], 'CASH_VOIDED'>;

export async function lockCollection(
  transaction: EntityManager,
  collectionId: string,
) {
  await transaction.query(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    [collectionId],
  );
}

export function isDue(payment: PaymentEntity, asOf = new Date()) {
  return (
    payment.status === 'PENDING' &&
    !!payment.expiresAt &&
    payment.expiresAt.getTime() <= asOf.getTime()
  );
}

export async function expireIfDue(
  transaction: EntityManager,
  payment: PaymentEntity,
  events: PaymentEvents,
  processId = getProcessId(),
  asOf?: Date,
): Promise<PaymentEntity> {
  if (!isDue(payment, asOf)) {
    return payment;
  }

  const event = mapNextPaymentStatus(payment);
  const { statusVersion } = event;

  await transaction.update(PaymentEntity, payment.id, {
    status: 'EXPIRED',
    statusVersion,
  });
  const performedAt = await recordPaymentChange(
    transaction,
    payment.id,
    'EXPIRED',
  );

  await enqueuePaymentEvent(
    transaction,
    events.expired,
    payment.id,
    {
      ...event,
      status: 'EXPIRED',
    },
    processId,
  );

  await enqueuePaymentAudit(
    transaction,
    payment,
    'payment.expire',
    processId,
    [{ name: 'status', before: payment.status, after: 'EXPIRED' }],
    undefined,
    performedAt,
  );

  return { ...payment, status: 'EXPIRED', statusVersion };
}

export function requestCancellation(
  database: DataSource,
  events: PaymentEvents,
  { collectionId, id }: PaymentEntity,
  processId?: string,
  staff?: PaymentCancellation,
) {
  return database.transaction(async (transaction) => {
    await lockCollection(transaction, collectionId);

    const payment = await transaction.findOneByOrFail(PaymentEntity, { id });

    if (staff && payment.status !== 'PENDING') {
      return null;
    }

    return cancelPayment(
      transaction,
      events,
      payment,
      'CALLER_REQUEST',
      processId,
      staff?.actorUserId,
      staff?.reason,
    );
  });
}

export function requestBulkCancellation(
  database: DataSource,
  events: PaymentEvents,
  ids: string[],
  staff: PaymentCancellation,
  processId: string,
) {
  return database.transaction(async (transaction) => {
    await transaction.query(
      `SELECT pg_advisory_xact_lock(hashtextextended(collection_id, 0))
       FROM (SELECT DISTINCT collection_id FROM payments
             WHERE id = ANY($1::uuid[]) AND method = 'transfer' AND status = 'PENDING') AS candidates
       ORDER BY collection_id`,
      [ids],
    );

    const payments = await transaction.findBy(PaymentEntity, {
      id: In(ids),
      method: 'transfer',
      status: 'PENDING',
    });

    const [updated] = await transaction.query<[{ id: string }[], number]>(
      `UPDATE payments
       SET status = 'CANCELLED', status_version = status_version + 1, open_request = false
       WHERE id = ANY($1::uuid[]) AND method = 'transfer' AND status = 'PENDING'
         AND expires_at > statement_timestamp()
       RETURNING id`,
      [payments.map(({ id }) => id)],
    );
    const cancelled = new Set(updated.map(({ id }) => id));

    if (!cancelled.size) {
      return cancelled;
    }

    await recordCancellations(
      transaction,
      events,
      payments.filter(({ id }) => cancelled.has(id)),
      'CALLER_REQUEST',
      processId,
      staff.actorUserId,
      staff.reason,
    );

    return cancelled;
  });
}

export async function cancelPayment(
  transaction: EntityManager,
  events: PaymentEvents,
  payment: PaymentEntity,
  reason: CancellationReason,
  processId = getProcessId(),
  actorUserId?: string,
  historyReason: string = reason,
  asOf = new Date(),
): Promise<PaymentEntity> {
  if (
    payment.status !== 'PENDING' ||
    !payment.expiresAt ||
    isDue(payment, asOf)
  ) {
    return expireIfDue(transaction, payment, events, processId, asOf);
  }

  const statusVersion = payment.statusVersion + 1;
  const openRequest = Boolean(
    payment.openRequest && reason === 'HOLD_SHORTENED',
  );

  await transaction.update(PaymentEntity, payment.id, {
    status: 'CANCELLED',
    statusVersion,
    openRequest,
  });
  await recordCancellations(
    transaction,
    events,
    [payment],
    reason,
    processId,
    actorUserId,
    historyReason,
  );

  return { ...payment, status: 'CANCELLED', statusVersion, openRequest };
}

export async function recordCancellations(
  transaction: EntityManager,
  events: PaymentEvents,
  payments: PaymentEntity[],
  reason: CancellationReason,
  processId: string,
  actorUserId: string | undefined,
  historyReason: string,
) {
  const ids = payments.map(({ id }) => id);

  const performedAt = await recordPaymentChange(
    transaction,
    ids,
    'CANCELLED',
    actorUserId,
    historyReason,
  );
  const topic =
    reason === 'CALLER_REQUEST' || reason === 'COLLECTION_PAID'
      ? events.cancelled
      : events.cancelledV2;

  await enqueuePaymentEvents<PaymentCancelledDto | PaymentCancelledV2Dto>(
    transaction,
    topic,
    payments.map((payment) => ({
      key: payment.id,
      payload: {
        ...mapNextPaymentStatus(payment),
        status: 'CANCELLED',
        reason,
      },
    })),
    processId,
  );

  await enqueuePaymentAudit(
    transaction,
    payments,
    'payment.cancel',
    processId,
    [
      { name: 'status', before: payments[0].status, after: 'CANCELLED' },
      { name: 'reason', after: reason },
    ],
    actorUserId,
    performedAt,
  );
}
