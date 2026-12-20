import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';

import type {
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import type { KafkaMessageContext } from '@common/kafka';

import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';

@Injectable()
export class BookingReceiptService {
  constructor(private readonly receipts: BookingReceiptRepository) {}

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
