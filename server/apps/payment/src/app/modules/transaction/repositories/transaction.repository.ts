import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  LessThanOrEqual,
  Not,
  type EntityManager,
  type Repository,
} from 'typeorm';

import type { CreatePaymentRequest } from '@common/interfaces/grpc/payment/v1/payment';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';
import { getProcessId } from '@common/utils/string.util';
import { PaymentEntity } from '@common/entities/payment.entity';

import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { enqueuePaymentAudit } from '@payment/transaction/repositories/payment-audit.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';

export async function lockCollection(
  transaction: EntityManager,
  collectionId: string,
) {
  await transaction.query(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    [collectionId],
  );
}

export async function lockPayment(
  transaction: EntityManager,
  where: { id: string } | { paymentCode: string },
) {
  const candidate = await transaction.findOne(PaymentEntity, {
    where,
    select: { collectionId: true },
  });

  if (!candidate) {
    return null;
  }

  await lockCollection(transaction, candidate.collectionId);

  return transaction.findOneByOrFail(PaymentEntity, where);
}

export function isCollectionPaid(
  transaction: EntityManager,
  collectionId: string,
) {
  return transaction.existsBy(PaymentEntity, {
    collectionId,
    status: 'SUCCEEDED',
  });
}

function isDue(payment: PaymentEntity) {
  return (
    payment.status === 'PENDING' && payment.expiresAt.getTime() <= Date.now()
  );
}

export async function expireIfDue(
  transaction: EntityManager,
  payment: PaymentEntity,
  events: PaymentEvents,
  processId = getProcessId(),
): Promise<PaymentEntity> {
  if (!isDue(payment)) {
    return payment;
  }

  const event = mapNextPaymentStatus(payment);
  const { statusVersion } = event;

  await transaction.update(PaymentEntity, payment.id, {
    status: 'EXPIRED',
    statusVersion,
  });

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

  await enqueuePaymentAudit(transaction, payment, 'payment.expire', processId, [
    { name: 'status', before: payment.status, after: 'EXPIRED' },
  ]);

  return { ...payment, status: 'EXPIRED', statusVersion };
}

@Injectable()
export class TransactionRepository {
  constructor(
    @InjectRepository(PaymentEntity)
    private readonly payments: Repository<PaymentEntity>,
    private readonly events: PaymentEvents,
  ) {}

  create(
    payment: PaymentEntity,
    request: CreatePaymentRequest,
    processId: string,
  ) {
    const { idempotencyKey, ...input } = request;
    const fingerprint = fingerprintCreateInput(input);

    return this.payments.manager.transaction(async (transaction) => {
      await transaction.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 1))',
        [idempotencyKey],
      );
      const [existing] = await transaction.query<
        { paymentId: string; fingerprint: string }[]
      >(
        'SELECT payment_id AS "paymentId", fingerprint FROM payment_idempotency WHERE key = $1',
        [idempotencyKey],
      );

      await lockCollection(transaction, payment.collectionId);

      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new ConflictException(IDEMPOTENCY_CONFLICT);
        }

        const original = await transaction.findOneByOrFail(PaymentEntity, {
          id: existing.paymentId,
        });

        return expireIfDue(transaction, original, this.events, processId);
      }

      const changedAmount = await transaction.existsBy(PaymentEntity, {
        collectionId: payment.collectionId,
        amount: Not(payment.amount),
      });

      if (changedAmount) {
        throw new ConflictException('Collection amount cannot change');
      }

      const paid = await isCollectionPaid(transaction, payment.collectionId);

      if (paid) {
        throw new ConflictException('Collection already paid');
      }

      let result = await transaction.findOneBy(PaymentEntity, {
        collectionId: payment.collectionId,
        status: 'PENDING',
      });

      if (result) {
        result = await expireIfDue(transaction, result, this.events, processId);
      }

      if (!result || result.status === 'EXPIRED') {
        await transaction.insert(PaymentEntity, payment);
        await enqueuePaymentAudit(
          transaction,
          payment,
          'payment.create',
          processId,
          [{ name: 'status', after: payment.status }],
        );

        result = payment;
      }

      await transaction.query(
        'INSERT INTO payment_idempotency (key, fingerprint, payment_id) VALUES ($1, $2, $3)',
        [idempotencyKey, fingerprint, result.id],
      );

      return result;
    });
  }

  async findById(id: string, processId: string) {
    const payment = await this.payments.findOneBy({ id });

    if (!payment || !isDue(payment)) {
      return payment;
    }

    return this.expirePayment(payment, processId);
  }

  async expireDue() {
    const due = await this.payments.find({
      select: { id: true, collectionId: true },
      where: { status: 'PENDING', expiresAt: LessThanOrEqual(new Date()) },
      order: { expiresAt: 'ASC' },
      take: 100,
    });

    for (const payment of due) {
      await this.expirePayment(payment);
    }
  }

  private expirePayment(
    { id, collectionId }: Pick<PaymentEntity, 'id' | 'collectionId'>,
    processId?: string,
  ) {
    return this.payments.manager.transaction(async (transaction) => {
      await lockCollection(transaction, collectionId);

      const current = await transaction.findOneByOrFail(PaymentEntity, { id });

      return expireIfDue(transaction, current, this.events, processId);
    });
  }
}
