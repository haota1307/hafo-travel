import { enqueueNotification } from '@common/notification-delivery/postgres';
import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, In } from 'typeorm';

import type { ReconciliationReason } from '@common/interfaces/kafka/payment-events.dto';
import type { RejectedBookingTransfer } from '@common/interfaces/grpc/payment/v1/payment';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import { PaymentEntity } from '@common/entities/payment.entity';
import { getProcessId } from '@common/utils/string.util';

import { PaymentClock } from '@payment/common/payment-clock';
import {
  lockBookingRefunds,
  minimumRetainedSince,
} from '@payment/refund/repositories/refund.repository';
import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import { PaymentEvents } from '@payment/transaction/payment-events';
import {
  enqueuePaymentAudit,
  enqueueTransactionAudit,
} from '@payment/transaction/repositories/payment-audit.repository';
import {
  cancelPayment,
  recordCancellations,
} from '@payment/transaction/repositories/payment-cancellation.repository';
import { recordPaymentChange } from '@payment/transaction/repositories/payment-history.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';
import {
  closeCollection,
  lockPayment,
} from '@payment/transaction/repositories/transaction.repository';

@Injectable()
export class IncomingTransferRepository {
  constructor(
    private readonly database: DataSource,
    private readonly events: PaymentEvents,
    private readonly clock: PaymentClock,
  ) {}

  record(
    transfer: IncomingTransferEntity,
    {
      conflictingCode,
      processId,
      actorUserId,
    }: { conflictingCode?: string; processId: string; actorUserId?: string },
    process: (transaction: EntityManager) => Promise<void>,
  ) {
    return this.database.transaction(async (transaction) => {
      if (transfer.source !== 'mock') {
        const existing = await this.linkSource(transaction, transfer);

        if (existing) {
          if (conflictingCode) {
            await this.flagConflictingCode(
              transaction,
              existing,
              conflictingCode,
              processId,
              actorUserId,
            );
          }

          return { transactionId: existing };
        }
      }

      const result = await transaction
        .createQueryBuilder()
        .insert()
        .into(IncomingTransferEntity)
        .values(transfer)
        .orIgnore()
        .returning('id')
        .execute();

      if (result.raw.length === 0) {
        const { provider, source, providerTransactionId } = transfer;
        const existing = await transaction.findOneByOrFail(
          IncomingTransferEntity,
          {
            provider,
            source,
            providerTransactionId,
          },
        );

        return { transactionId: existing.id };
      }

      if (transfer.source !== 'mock') {
        await this.saveSource(transaction, transfer, transfer.id);
      }

      await process(transaction);

      return { transactionId: transfer.id };
    });
  }

  findPaymentReferences(transaction: EntityManager, codes: string[]) {
    return transaction.find(PaymentEntity, {
      where: { paymentCode: In(codes.map((code) => code.toUpperCase())) },
      select: { referenceId: true },
    });
  }

  hasOpenRequest(transaction: EntityManager, collectionId: string) {
    return transaction.existsBy(PaymentEntity, {
      collectionId,
      openRequest: true,
    });
  }

  private async flagConflictingCode(
    transaction: EntityManager,
    id: string,
    code: string,
    processId: string,
    actorUserId?: string,
  ) {
    const transfer = await transaction.findOneOrFail(IncomingTransferEntity, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });

    if (
      !transfer.paymentId ||
      transfer.reconciliationReason ||
      transfer.reconciliation
    ) {
      return;
    }

    await this.requireReconciliation(
      transaction,
      { ...transfer, code },
      'CONFLICTING_CODE',
      processId,
      transfer.paymentId,
      actorUserId,
    );
  }

  private async linkSource(
    transaction: EntityManager,
    transfer: IncomingTransferEntity,
  ) {
    const {
      provider,
      source,
      providerTransactionId,
      bankCode,
      accountNumber,
      referenceCode,
    } = transfer;
    const identity = [provider, source, providerTransactionId];

    await transaction.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 1))',
      [JSON.stringify(identity)],
    );
    const sources = await transaction.query<{ transfer_id: string }[]>(
      `SELECT transfer_id
       FROM transfer_source_ids
       WHERE provider = $1 AND source = $2 AND provider_transaction_id = $3`,
      identity,
    );

    const existing = sources.at(0);

    if (existing) {
      return existing.transfer_id;
    }

    const second = new Date(
      Math.floor(transfer.occurredAt.getTime() / 1000) * 1000,
    );
    const details = [
      provider,
      bankCode,
      accountNumber,
      transfer.amount,
      second,
      transfer.content,
    ];

    await transaction.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 2))',
      [JSON.stringify(details)],
    );
    const matches = await transaction.query<{ id: string }[]>(
      `
      SELECT id
      FROM incoming_transfers t
      WHERE provider = $1 AND bank_code = $2 AND account_number = $3 AND amount = $4
        AND occurred_at >= $5::timestamptz
        AND occurred_at < $5::timestamptz + interval '1 second'
        AND content = $6 AND source <> $7
        AND (
          $8::text IS NULL
          OR NULLIF(trim(reference_code), '') IS NULL
          OR trim(reference_code) = $8
        )
        AND NOT EXISTS (
          SELECT 1
          FROM transfer_source_ids
          WHERE transfer_id = t.id AND source = $7
        )
      ORDER BY trim(reference_code) = $8 DESC NULLS LAST, id
      LIMIT 1
    `,
      [...details, source, referenceCode?.trim() || null],
    );

    const match = matches.at(0);

    if (match) {
      await this.saveSource(transaction, transfer, match.id);
    }

    return match?.id;
  }

  private async saveSource(
    transaction: EntityManager,
    transfer: IncomingTransferEntity,
    id: string,
  ) {
    await transaction.query(
      'INSERT INTO transfer_source_ids (provider,source,provider_transaction_id,transfer_id) VALUES ($1,$2,$3,$4)',
      [transfer.provider, transfer.source, transfer.providerTransactionId, id],
    );
  }

  async requireReconciliation(
    transaction: EntityManager,
    transfer: IncomingTransferEntity,
    reason: ReconciliationReason,
    processId: string,
    candidatePaymentId?: string,
    actorUserId?: string,
  ) {
    const candidate = candidatePaymentId
      ? await transaction.findOneBy(PaymentEntity, { id: candidatePaymentId })
      : null;

    await transaction.update(IncomingTransferEntity, transfer.id, {
      code: transfer.code,
      reconciliationReason: reason,
      candidatePaymentId,
    });

    await enqueueNotification(
      transaction,
      {
        type: 'TRANSACTION_RECONCILIATION_REQUIRED',
        priority: 'ATTENTION',
        occurredAt: new Date().toISOString(),
        occurrenceId: transfer.id,
        actorUserId,
        target: { kind: 'TRANSACTION', id: transfer.id },
        work: {
          key: 'reconciliation:' + transfer.id,
          version: 1,
          action: 'OPEN',
        },
        data: {
          amountVnd: String(transfer.amount),
          linked: String(Boolean(candidate?.bookingCode)),
        },
      },
      processId,
    );

    await enqueuePaymentEvent(
      transaction,
      this.events.reconciliationRequired,
      transfer.id,
      {
        transactionId: transfer.id,
        providerTransactionId: transfer.providerTransactionId ?? '',
        paymentId: candidatePaymentId,
        collectionId: candidate?.bookingCode
          ? candidate.collectionId
          : undefined,
        amount: transfer.amount,
        currency: 'VND',
        reason,
      },
      processId,
    );

    await enqueueTransactionAudit(
      transaction,
      transfer.id,
      transfer.paymentId
        ? 'transaction.requireReconciliation'
        : 'transaction.receive',
      processId,
      [
        {
          name: 'status',
          ...(transfer.paymentId && { before: 'MATCHED' }),
          after: 'RECONCILIATION_REQUIRED',
        },
        { name: 'reason', after: reason },
      ],
      actorUserId,
    );
  }

  rejectBookingTransfer(
    referenceId: string,
    {
      paymentId,
      transactionId,
      duringCustomerRequest,
    }: RejectedBookingTransfer,
    processId: string,
    database: DataSource | EntityManager = this.database,
  ) {
    return database.transaction(async (transaction) => {
      const transfer = await transaction.findOne(IncomingTransferEntity, {
        where: { id: transactionId, paymentId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!transfer || transfer.source === 'cash' || transfer.reconciliation) {
        return {};
      }

      const payment = await lockPayment(transaction, { id: paymentId });

      if (
        !payment?.bookingCode ||
        payment.referenceId !== referenceId ||
        payment.status !== 'SUCCEEDED'
      ) {
        return {};
      }

      await lockBookingRefunds(transaction, referenceId);
      const minimum = await minimumRetainedSince(
        transaction,
        referenceId,
        transfer.occurredAt,
      );

      if (minimum < payment.amount) {
        throw new ConflictException('TRANSFER_REFUND_BALANCE');
      }

      await transaction.update(PaymentEntity, paymentId, {
        status: 'CANCELLED',
        statusVersion: payment.statusVersion + 1,
        openRequest: false,
      });
      await transaction.update(IncomingTransferEntity, transactionId, {
        paymentId: null,
      });
      await this.requireReconciliation(
        transaction,
        transfer,
        'CANCELLED',
        processId,
        paymentId,
      );
      await recordCancellations(
        transaction,
        this.events,
        [payment],
        duringCustomerRequest ? 'CALLER_REQUEST' : 'BOOKING_CANCELLED',
        processId,
        undefined,
        duringCustomerRequest
          ? 'CUSTOMER_REQUEST_PENDING'
          : 'BOOKING_CANCELLED',
      );

      return {};
    });
  }

  async confirm(
    transaction: EntityManager,
    payment: PaymentEntity,
    transactionId: string,
    processId = getProcessId(),
    actorUserId?: string,
    historyReason?: string,
  ) {
    const event = mapNextPaymentStatus(payment);
    const { statusVersion } = event;

    await transaction.update(IncomingTransferEntity, transactionId, {
      paymentId: payment.id,
    });
    await transaction.update(PaymentEntity, payment.id, {
      status: 'SUCCEEDED',
      statusVersion,
      openRequest: false,
    });
    const performedAt = await recordPaymentChange(
      transaction,
      payment.id,
      'SUCCEEDED',
      actorUserId,
      historyReason,
    );
    await enqueuePaymentEvent(
      transaction,
      this.events.succeeded,
      payment.id,
      {
        ...event,
        transactionId,
        status: 'SUCCEEDED',
        ...(payment.cancelledDepartureId
          ? { cancelledDepartureId: payment.cancelledDepartureId }
          : payment.bookingCode && {
              bookingTransfer: true,
              paymentCode: payment.paymentCode,
              bookingTransferMatchedAt: this.clock.now().toISOString(),
            }),
      },
      processId,
    );

    await enqueuePaymentAudit(
      transaction,
      payment,
      'payment.succeed',
      processId,
      [{ name: 'status', before: payment.status, after: 'SUCCEEDED' }],
      actorUserId,
      performedAt,
    );

    if (payment.status === 'EXPIRED') {
      await closeCollection(transaction, payment.collectionId);

      const replacement = await transaction.findOneBy(PaymentEntity, {
        collectionId: payment.collectionId,
        status: 'PENDING',
      });

      if (replacement) {
        await cancelPayment(
          transaction,
          this.events,
          replacement,
          'COLLECTION_PAID',
          processId,
          actorUserId,
        );
      }
    }

    return performedAt;
  }
}
