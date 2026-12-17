import type { DataSource, EntityManager } from 'typeorm';

import type { PaymentCancelledDto } from '@common/interfaces/kafka/payment-events.dto';
import { getProcessId } from '@common/utils/string.util';
import { PaymentEntity } from '@common/entities/payment.entity';

import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import type { PaymentEvents } from '@payment/transaction/payment-events';
import { enqueuePaymentAudit } from '@payment/transaction/repositories/payment-audit.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';
import {
  expireIfDue,
  lockCollection,
} from '@payment/transaction/repositories/transaction.repository';

export function requestCancellation(
  database: DataSource,
  events: PaymentEvents,
  { collectionId, id }: PaymentEntity,
  processId?: string,
) {
  return database.transaction(async (transaction) => {
    await lockCollection(transaction, collectionId);

    const payment = await transaction.findOneByOrFail(PaymentEntity, { id });

    return cancelPayment(
      transaction,
      events,
      payment,
      'CALLER_REQUEST',
      processId,
    );
  });
}

export async function cancelPayment(
  transaction: EntityManager,
  events: PaymentEvents,
  payment: PaymentEntity,
  reason: PaymentCancelledDto['reason'],
  processId = getProcessId(),
  actorUserId?: string,
): Promise<PaymentEntity> {
  if (
    payment.status !== 'PENDING' ||
    payment.expiresAt.getTime() <= Date.now()
  ) {
    return expireIfDue(transaction, payment, events, processId);
  }

  const event = mapNextPaymentStatus(payment);
  const { statusVersion } = event;

  await transaction.update(PaymentEntity, payment.id, {
    status: 'CANCELLED',
    statusVersion,
  });
  await enqueuePaymentEvent(
    transaction,
    events.cancelled,
    payment.id,
    {
      ...event,
      status: 'CANCELLED',
      reason,
    },
    processId,
  );

  await enqueuePaymentAudit(
    transaction,
    payment,
    'payment.cancel',
    processId,
    [
      { name: 'status', before: payment.status, after: 'CANCELLED' },
      { name: 'reason', after: reason },
    ],
    actorUserId,
  );

  return { ...payment, status: 'CANCELLED', statusVersion };
}
