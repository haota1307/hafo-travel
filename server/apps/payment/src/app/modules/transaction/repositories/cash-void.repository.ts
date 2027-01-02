import { ConflictException, NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { DataSource } from 'typeorm';

import type { PaymentCancellation } from '@common/interfaces/grpc/payment/v1/payment';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import { PaymentEntity } from '@common/entities/payment.entity';

import {
  minimumRetainedSince,
  lockBookingRefunds,
} from '@payment/refund/repositories/refund.repository';
import { mapNextPaymentStatus } from '@payment/transaction/mappers/payment.mapper';
import type { PaymentEvents } from '@payment/transaction/payment-events';
import {
  enqueuePaymentAudit,
  enqueueTransactionAudit,
} from '@payment/transaction/repositories/payment-audit.repository';
import { recordPaymentChange } from '@payment/transaction/repositories/payment-history.repository';
import { enqueuePaymentEvent } from '@payment/transaction/repositories/payment-outbox.repository';
import { lockPayment } from '@payment/transaction/repositories/transaction.repository';

export function voidCashReceipt(
  database: DataSource,
  events: PaymentEvents,
  paymentId: string,
  { actorUserId, reason }: PaymentCancellation,
  processId: string,
) {
  return database.transaction(async (transaction) => {
    const payment = await lockPayment(transaction, { id: paymentId });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.method !== 'cash' || payment.status !== 'SUCCEEDED') {
      throw new ConflictException('Cash receipt cannot be voided');
    }

    const receipt = await transaction.findOneByOrFail(IncomingTransferEntity, {
      paymentId,
      source: 'cash',
    });
    const bookingId = payment.referenceId;

    if (payment.bookingCode != null && isUUID(bookingId)) {
      await lockBookingRefunds(transaction, bookingId);

      const minimum = await minimumRetainedSince(
        transaction,
        bookingId,
        receipt.occurredAt,
      );

      if (minimum < payment.amount) {
        throw new ConflictException('CASH_VOID_REFUND_BALANCE');
      }
    }

    const event = mapNextPaymentStatus(payment);
    const status = 'CANCELLED' as const;

    await transaction.update(PaymentEntity, paymentId, {
      status,
      statusVersion: event.statusVersion,
    });
    const performedAt = await recordPaymentChange(
      transaction,
      paymentId,
      status,
      actorUserId,
      reason,
    );
    await enqueuePaymentEvent(
      transaction,
      events.cancelledV2,
      paymentId,
      { ...event, status, reason: 'CASH_VOIDED', transactionId: receipt.id },
      processId,
    );
    await enqueuePaymentAudit(
      transaction,
      payment,
      'payment.voidCash',
      processId,
      [{ name: 'status', before: payment.status, after: status }],
      actorUserId,
      performedAt,
    );
    await enqueueTransactionAudit(
      transaction,
      receipt.id,
      'transaction.voidCash',
      processId,
      [
        { name: 'status', before: 'MATCHED', after: status },
        { name: 'paymentId', after: paymentId },
      ],
      actorUserId,
      performedAt,
    );

    return { ...payment, status, statusVersion: event.statusVersion };
  });
}
