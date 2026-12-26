import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';

import type {
  PaymentCancelledDto,
  PaymentExpiredDto,
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import type { KafkaMessageContext } from '@common/kafka';

import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';

@Injectable()
export class BookingReceiptService {
  constructor(
    private readonly receipts: BookingReceiptRepository,
    private readonly paymentUpdates: BookingPaymentUpdatesService,
  ) {}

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

    const bookingId = await this.receipts.review(event);

    if (bookingId) {
      await this.paymentUpdates.publish(bookingId);
    }
  }

  async apply(
    event:
      | PaymentSucceededDto
      | PaymentCancelledDto
      | PaymentCancelledV2Dto
      | PaymentExpiredDto,
    { key, metadata }: KafkaMessageContext,
  ) {
    if (
      metadata.source !== 'payment' ||
      key !== event.paymentId ||
      !isUUID(event.referenceId) ||
      !isUUID(event.collectionId)
    ) {
      return;
    }

    if (
      event.status === 'SUCCEEDED' ||
      (event.status === 'CANCELLED' && event.reason === 'CASH_VOIDED')
    ) {
      if (!event.transactionId) {
        return;
      }

      await this.receipts.record(
        { ...event, transactionId: event.transactionId },
        metadata,
      );
    }

    await this.paymentUpdates.publish(event.referenceId);
  }
}
