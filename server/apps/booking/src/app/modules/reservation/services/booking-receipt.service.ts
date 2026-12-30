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
import {
  SagaOrchestrationWorker,
  SagaStartConflictError,
} from '@common/saga-orchestration';

import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';

@Injectable()
export class BookingReceiptService {
  constructor(
    private readonly receipts: BookingReceiptRepository,
    private readonly paymentUpdates: BookingPaymentUpdatesService,
    private readonly sagas: BookingSagaOptions,
    private readonly worker: SagaOrchestrationWorker,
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

    if (event.status === 'SUCCEEDED' && event.bookingTransfer) {
      const { messageId, processId } = metadata;

      try {
        const references = await this.receipts.references(event.referenceId);

        if (event.paymentCode) {
          references.push(event.paymentCode);
        }

        const runId = await this.sagas.service.start(
          this.sagas.settlement,
          { event, messageId, processId },
          { references, idempotency: { subject: 'payment', key: messageId } },
        );

        await this.worker.runIfDue(runId);
      } catch (error) {
        if (!(error instanceof SagaStartConflictError)) {
          throw error;
        }
      }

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
        this.sagas.service,
      );
    }

    await this.paymentUpdates.publish(event.referenceId);
  }
}
