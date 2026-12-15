import type { DataSource, EntityManager } from 'typeorm';

import type { PaymentCancelledDto } from '@common/interfaces/kafka/payment-events.dto';
import { PaymentEntity } from '@common/schemas/payment.entity';

import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import type { PaymentEvents } from '@payment/transaction/payment-events';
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
  processId?: string,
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

  return { ...payment, status: 'CANCELLED', statusVersion };
}
