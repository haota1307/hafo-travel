import { enqueueNotification } from '@common/notification-delivery/postgres';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { TransactionReconciliation } from '@common/interfaces/grpc/payment/v1/payment';
import type {
  PaymentReconciledDto,
  ReconciliationReason,
} from '@common/interfaces/kafka/payment-events.dto';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';

import { PaymentEvents } from '@payment/transaction/payment-events';
import { enqueueTransactionAudit } from '@payment/transaction/repositories/payment-audit.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';
import {
  lockPayment,
  isCollectionPaid,
} from '@payment/transaction/repositories/transaction.repository';

@Injectable()
export class ReconciliationRepository {
  constructor(
    private readonly database: DataSource,
    private readonly events: PaymentEvents,
  ) {}

  withTransfer(
    id: string,
    process: (
      transaction: EntityManager,
      transfer: IncomingTransferEntity | null,
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (transaction) => {
      const transfer = await transaction.findOne(IncomingTransferEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      await process(transaction, transfer);

      return { transactionId: id };
    });
  }

  async lockPayment(transaction: EntityManager, id: string) {
    const payment = await lockPayment(transaction, { id });

    if (!payment) {
      return null;
    }

    const paid = await isCollectionPaid(transaction, payment.collectionId);

    return { payment, paid };
  }

  async complete(
    transaction: EntityManager,
    event: PaymentReconciledDto,
    actorUserId: string,
    reason: string,
    reconciliationReason: ReconciliationReason,
    processId: string,
    performedAt = new Date().toISOString(),
  ) {
    const reconciliation: TransactionReconciliation = {
      action: event.action,
      actorUserId,
      reason,
      performedAt,
    };

    await transaction.update(IncomingTransferEntity, event.transactionId, {
      reconciliation,
    });

    await enqueueNotification(
      transaction,
      {
        type: 'TRANSACTION_RECONCILED',
        priority: 'ATTENTION',
        occurredAt: performedAt,
        occurrenceId: event.transactionId,
        actorUserId,
        target: { kind: 'TRANSACTION', id: event.transactionId },
        work: {
          key: 'reconciliation:' + event.transactionId,
          version: 2,
          action: 'COMPLETE',
        },
        data: {},
      },
      processId,
    );

    await enqueuePaymentEvent(
      transaction,
      this.events.reconciled,
      event.transactionId,
      event,
      processId,
    );

    await enqueueTransactionAudit(
      transaction,
      event.transactionId,
      'transaction.reconcile',
      processId,
      [
        {
          name: 'status',
          before: 'RECONCILIATION_REQUIRED',
          after: 'RECONCILED',
        },
        { name: 'reason', after: reconciliationReason },
        { name: 'resolution', after: event.action },
        ...(event.action === 'CONFIRMED'
          ? [{ name: 'paymentId', after: event.paymentId }]
          : []),
      ],
      actorUserId,
      performedAt,
    );
  }
}
