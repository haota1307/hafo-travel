import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';

import type {
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import type { KafkaMessageContext } from '@common/kafka';

import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';

@Injectable()
export class BookingReceiptService {
  constructor(private readonly receipts: BookingReceiptRepository) {}

  async review(
    event: PaymentReconciliationRequiredDto | PaymentReconciledDto,
    { key, metadata }: KafkaMessageContext,
  ) {
    if (
      metadata.source !== 'payment' ||
      key !== event.transactionId ||
      ('amount' in event && !event.collectionId)
    ) {
      return;
    }

    await this.receipts.review(event);
  }

  async apply(
    event: PaymentSucceededDto | PaymentCancelledV2Dto,
    { key, metadata }: KafkaMessageContext,
  ) {
    if (
      metadata.source !== 'payment' ||
      key !== event.paymentId ||
      !isUUID(event.referenceId) ||
      !isUUID(event.collectionId) ||
      (event.status === 'CANCELLED' && event.reason !== 'CASH_VOIDED') ||
      !event.transactionId
    ) {
      return;
    }

    await this.receipts.record(
      { ...event, transactionId: event.transactionId },
      metadata,
    );
  }
}
