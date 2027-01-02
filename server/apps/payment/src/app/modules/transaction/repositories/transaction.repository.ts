import { randomUUID } from 'node:crypto';

import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  LessThanOrEqual,
  Not,
  type EntityManager,
  type Repository,
} from 'typeorm';

import type {
  BookingCollectionsRequest,
  CashReceipt,
  CreatePaymentRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import { PaymentEntity } from '@common/entities/payment.entity';

import { bookingRefundTotal } from '@payment/refund/repositories/refund.repository';
import {
  cancelPayment,
  expireIfDue,
  isDue,
  lockCollection,
} from '@payment/transaction/repositories/payment-cancellation.repository';
import { PaymentEvents } from '@payment/transaction/payment-events';
import {
  enqueuePaymentAudit,
  enqueueTransactionAudit,
} from '@payment/transaction/repositories/payment-audit.repository';
import { recordPaymentChange } from '@payment/transaction/repositories/payment-history.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';

export { expireIfDue, lockCollection };

export function closeCollection(
  transaction: EntityManager,
  collectionId: string,
) {
  return transaction.update(
    PaymentEntity,
    { collectionId, openRequest: true },
    { openRequest: false },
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

export async function lockBookingCollections(
  transaction: EntityManager,
  referenceId: string,
  collectionIds?: string[],
) {
  const where = {
    referenceId,
    openRequest: true,
    ...(collectionIds ? { collectionId: In(collectionIds) } : {}),
  };
  const open = await transaction.find(PaymentEntity, {
    select: { collectionId: true },
    where,
    order: { collectionId: 'ASC' },
  });

  for (const candidate of open) {
    await lockCollection(transaction, candidate.collectionId);
  }

  return transaction.find(PaymentEntity, {
    where,
    order: { createdAt: 'DESC', id: 'DESC' },
  });
}

export function isBookingAmountCompatible(
  { paymentType, amount }: PaymentEntity,
  totalVnd: number,
  retained: number,
) {
  if (paymentType === 'full') {
    return amount === totalVnd - retained;
  }

  return paymentType !== 'deposit' || amount < totalVnd;
}

async function prepareBookingRequest(
  transaction: EntityManager,
  payment: PaymentEntity,
  booking: NonNullable<CreatePaymentRequest['booking']>,
  events: PaymentEvents,
  processId: string,
  replacePaymentId?: string,
) {
  const { referenceId, collectionId, amount } = payment;
  const { reissuePaymentId, switchDepositPaymentId, totalVnd } = booking;
  const current = await lockBookingCollections(transaction, referenceId);
  const previous = current.find((item) => item.collectionId === collectionId);

  if (
    reissuePaymentId &&
    (!previous ||
      previous.id !== reissuePaymentId ||
      previous.paymentType !== payment.paymentType ||
      (previous.status === 'PENDING' && !isDue(previous, payment.createdAt)))
  ) {
    throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
  }

  const [{ paid, retained, depositPaid }] = await transaction.query<
    { paid: number; retained: number; depositPaid: boolean }[]
  >(
    `SELECT COALESCE(sum(amount), 0)::float8 AS paid,
      (COALESCE(sum(amount), 0) - ${bookingRefundTotal})::float8 AS retained,
      bool_or(payment_type = 'deposit') AS "depositPaid"
      FROM payments WHERE reference_id = $1 AND booking_code IS NOT NULL AND status = 'SUCCEEDED'`,
    [referenceId],
  );
  const deposit = current.find(({ id }) => id === switchDepositPaymentId);

  if (
    switchDepositPaymentId &&
    (paid !== 0 ||
      !deposit ||
      deposit.method !== 'transfer' ||
      deposit.paymentType !== 'deposit' ||
      deposit.createdBy !== payment.createdBy ||
      payment.paymentType !== 'full')
  ) {
    throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
  }

  if (deposit) {
    await cancelPayment(
      transaction,
      events,
      deposit,
      'CALLER_REQUEST',
      processId,
      payment.createdBy,
      'SWITCH_TO_FULL',
      payment.createdAt,
    );
    await closeCollection(transaction, deposit.collectionId);
  }

  const inactive: PaymentEntity[] = [];
  let pending = 0;

  for (const item of current) {
    if (item.id === deposit?.id) {
      continue;
    }

    const request = await expireIfDue(
      transaction,
      item,
      events,
      processId,
      payment.createdAt,
    );

    if (request.status === 'PENDING') {
      pending += request.amount;
    } else {
      inactive.push(request);
    }
  }

  if (
    retained + pending + amount > totalVnd ||
    (payment.paymentType === 'supplement' && !depositPaid) ||
    (payment.paymentType === 'deposit' && (depositPaid || pending > 0)) ||
    !isBookingAmountCompatible(payment, totalVnd, retained)
  ) {
    throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
  }

  let available = totalVnd - retained - pending - amount;

  for (const item of inactive.reverse()) {
    if (
      item.id === reissuePaymentId ||
      item.amount > available ||
      (!replacePaymentId &&
        !reissuePaymentId &&
        item.paymentType !== 'supplement')
    ) {
      await closeCollection(transaction, item.collectionId);
    } else {
      available -= item.amount;
    }
  }
}

@Injectable()
export class TransactionRepository {
  constructor(
    @InjectRepository(PaymentEntity)
    private readonly payments: Repository<PaymentEntity>,
    private readonly events: PaymentEvents,
  ) {}

  async collections(
    {
      referenceId,
      collectionId,
      includeCurrent,
      includeTransferReview,
      cancelledDepartureId,
      departureChangeId,
    }: BookingCollectionsRequest,
    asOf?: Date,
  ) {
    const [totals] = await this.payments.manager.query<
      {
        paidVnd: number;
        retainedVnd: number;
        pendingVnd: number;
        depositPaid: boolean;
        transferNeedsReview: boolean | null;
        departureCancellationApplied: boolean | null;
        departureChangeApplied: boolean | null;
      }[]
    >(
      `SELECT COALESCE(sum(amount) FILTER (WHERE status = 'SUCCEEDED'), 0)::float8 AS "paidVnd",
          (COALESCE(sum(amount) FILTER (WHERE status = 'SUCCEEDED'), 0) - ${bookingRefundTotal})::float8 AS "retainedVnd",
          COALESCE(sum(amount) FILTER (WHERE status = 'PENDING' AND expires_at > COALESCE($2, now())), 0)::float8 AS "pendingVnd",
          count(*) FILTER (WHERE status = 'SUCCEEDED' AND payment_type = 'deposit') > 0 AS "depositPaid",
          CASE WHEN $3::boolean THEN EXISTS (
            SELECT 1 FROM payments payment JOIN incoming_transfers transfer ON transfer.candidate_payment_id = payment.id
            WHERE payment.reference_id = $1 AND payment.booking_code IS NOT NULL
              AND transfer.reconciliation_reason IS NOT NULL AND transfer.reconciliation IS NULL
          ) END AS "transferNeedsReview",
          CASE WHEN $4::text IS NOT NULL THEN EXISTS (
            SELECT 1 FROM closed_booking_collections WHERE reference_id=$1 AND departure_id=$4
          ) END AS "departureCancellationApplied",
          CASE WHEN $5::text IS NOT NULL THEN EXISTS (
            SELECT 1 FROM booking_departure_changes WHERE reference_id=$1 AND change_id=$5
          ) END AS "departureChangeApplied"
        FROM payments WHERE reference_id = $1 AND booking_code IS NOT NULL`,
      [
        referenceId,
        asOf,
        includeTransferReview,
        cancelledDepartureId,
        departureChangeId,
      ],
    );
    const original = collectionId
      ? await this.payments.findOne({
          where: { referenceId, collectionId },
          order: { createdAt: 'ASC' },
        })
      : null;

    const current = includeCurrent
      ? await this.payments
          .createQueryBuilder('payment')
          .where('payment.referenceId = :referenceId', { referenceId })
          .andWhere('payment.openRequest AND payment.method = :method', {
            method: 'transfer',
          })
          .orderBy(
            "payment.status = 'PENDING' AND payment.expiresAt > :asOf",
            'DESC',
          )
          .addOrderBy('payment.createdAt', 'DESC')
          .addOrderBy('payment.id', 'DESC')
          .setParameter('asOf', asOf)
          .limit(1)
          .getOne()
      : null;

    return {
      ...totals,
      original,
      current,
      transferNeedsReview: totals.transferNeedsReview ?? undefined,
      departureCancellationApplied:
        totals.departureCancellationApplied ?? undefined,
      departureChangeApplied: totals.departureChangeApplied ?? undefined,
    };
  }

  create(
    payment: PaymentEntity,
    request: CreatePaymentRequest,
    processId: string,
  ) {
    const { idempotencyKey, booking, ...input } = request;
    const replacePaymentId = request.cash?.replacePaymentId;
    const bookingTerms = booking?.switchDepositPaymentId
      ? {
          ...booking,
          adjustmentSequence: undefined,
          customerName: undefined,
          customerPhone: undefined,
          customerEmail: undefined,
        }
      : booking && { ...booking, adjustmentSequence: undefined };

    const fingerprint = fingerprintCreateInput(
      replacePaymentId
        ? {
            referenceId: request.referenceId,
            amount: request.amount,
            paymentType: request.booking?.paymentType,
            cash: request.cash,
          }
        : request.booking?.reissuePaymentId
          ? {
              paymentId: request.booking.reissuePaymentId,
              expiresInMinutes: request.expiresInMinutes,
            }
          : { ...input, booking: bookingTerms },
    );

    return this.payments.manager.transaction(async (transaction) => {
      await transaction.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 1))',
        [idempotencyKey],
      );
      const keys = await transaction.query<
        { paymentId: string; fingerprint: string }[]
      >(
        'SELECT payment_id AS "paymentId", fingerprint FROM payment_idempotency WHERE key = $1',
        [idempotencyKey],
      );

      if (request.booking) {
        await transaction.query(
          'SELECT pg_advisory_xact_lock(hashtextextended($1, 7))',
          [payment.referenceId],
        );
        await transaction.query(
          'SELECT pg_advisory_xact_lock(hashtextextended($1, 4))',
          [payment.referenceId],
        );
      }

      await lockCollection(transaction, payment.collectionId);

      const existing = keys.at(0);

      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new ConflictException(IDEMPOTENCY_CONFLICT);
        }

        const original = await transaction.findOneByOrFail(PaymentEntity, {
          id: existing.paymentId,
        });

        return expireIfDue(transaction, original, this.events, processId);
      }

      if (request.booking) {
        const [{ sequence }] = await transaction.query<{ sequence: number }[]>(
          `SELECT coalesce(max(sequence),0) AS sequence FROM payment_adjustments
           WHERE booking_id=$1 AND result IS NOT NULL`,
          [payment.referenceId],
        );

        if ((request.booking.adjustmentSequence ?? 0) !== sequence) {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }

        const closed = await transaction.query<{ reference_id: string }[]>(
          `SELECT reference_id FROM closed_bookings WHERE reference_id = $1
           UNION ALL SELECT reference_id FROM closed_booking_collections WHERE reference_id=$1 AND collection_id=$2`,
          [payment.referenceId, payment.collectionId],
        );

        if (closed.length) {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }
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

      if (replacePaymentId) {
        if (
          !result?.openRequest ||
          result.id !== replacePaymentId ||
          result.referenceId !== payment.referenceId ||
          result.paymentType !== payment.paymentType ||
          result.method !== 'transfer'
        ) {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }

        const cancelled = await cancelPayment(
          transaction,
          this.events,
          result,
          'SWITCH_TO_CASH',
          processId,
          payment.createdBy,
        );

        if (cancelled.status !== 'CANCELLED') {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }

        result = null;
      } else if (result && request.cash) {
        throw new ConflictException('Collection already pending');
      }

      if (result) {
        result = await expireIfDue(
          transaction,
          result,
          this.events,
          processId,
          payment.createdAt,
        );
      }

      if (!result || result.status === 'EXPIRED') {
        if (request.booking) {
          await prepareBookingRequest(
            transaction,
            payment,
            request.booking,
            this.events,
            processId,
            replacePaymentId,
          );
        }

        if (replacePaymentId) {
          const inserted = await transaction
            .createQueryBuilder()
            .insert()
            .into(PaymentEntity)
            .values({ ...payment, createdAt: () => 'clock_timestamp()' })
            .returning(['createdAt'])
            .execute();

          payment.createdAt = inserted.raw[0].created_at;
        } else {
          await transaction.insert(PaymentEntity, payment);
        }

        await enqueuePaymentAudit(
          transaction,
          payment,
          request.booking?.reissuePaymentId
            ? 'payment.reissue'
            : 'payment.create',
          processId,
          [{ name: 'status', after: payment.status }],
          payment.createdBy,
        );

        if (request.cash) {
          await this.recordCash(transaction, payment, request.cash, processId);
        }

        result = payment;
      } else if (request.booking?.reissuePaymentId) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      await transaction.query(
        'INSERT INTO payment_idempotency (key, fingerprint, payment_id) VALUES ($1, $2, $3)',
        [idempotencyKey, fingerprint, result.id],
      );

      return result;
    });
  }

  private async recordCash(
    transaction: EntityManager,
    payment: PaymentEntity,
    cash: CashReceipt,
    processId: string,
  ) {
    const transactionId = randomUUID();

    await transaction.insert(IncomingTransferEntity, {
      id: transactionId,
      source: 'cash',
      amount: payment.amount,
      paymentId: payment.id,
      occurredAt: new Date(cash.occurredAt),
      note: cash.note,
    });
    const performedAt = await recordPaymentChange(
      transaction,
      payment.id,
      'SUCCEEDED',
      payment.createdBy,
    );
    await enqueuePaymentEvent(
      transaction,
      this.events.succeeded,
      payment.id,
      {
        paymentId: payment.id,
        referenceId: payment.referenceId,
        collectionId: payment.collectionId,
        amount: payment.amount,
        currency: 'VND',
        statusVersion: payment.statusVersion,
        status: 'SUCCEEDED',
        transactionId,
        cashHolderId: payment.createdBy,
      },
      processId,
    );
    await enqueueTransactionAudit(
      transaction,
      transactionId,
      'transaction.collectCash',
      processId,
      [
        { name: 'status', after: 'MATCHED' },
        { name: 'paymentId', after: payment.id },
      ],
      payment.createdBy,
      performedAt,
    );
  }

  async findById(id: string, processId: string, bookingId?: string) {
    if (bookingId) {
      return this.payments.findOneBy({ id, referenceId: bookingId });
    }

    const payment = await this.payments.findOneBy({ id });

    if (!payment || !isDue(payment)) {
      return payment;
    }

    return this.expirePayment(payment, processId);
  }

  collectionSettlement(payment: PaymentEntity) {
    return this.payments
      .createQueryBuilder('settlement')
      .where({
        referenceId: payment.referenceId,
        collectionId: payment.collectionId,
        status: 'SUCCEEDED',
        method: 'transfer',
      })
      .andWhere(
        `EXISTS (
          SELECT 1 FROM payment_history
          WHERE payment_id = :paymentId AND action = 'CANCELLED' AND reason = 'COLLECTION_PAID'
        )`,
        { paymentId: payment.id },
      )
      .getOne();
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
