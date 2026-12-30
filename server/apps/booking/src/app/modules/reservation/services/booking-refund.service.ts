import { Injectable } from '@nestjs/common';

import type { RefundInput } from '@common/interfaces/grpc/payment/v1/payment';
import type { RefundChangedDto } from '@common/interfaces/kafka/payment-events.dto';
import type { KafkaMessageContext } from '@common/kafka';
import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';

@Injectable()
export class BookingRefundService {
  constructor(
    private readonly receipts: BookingReceiptRepository,
    private readonly payments: BookingPaymentService,
    private readonly sagas: BookingSagaOptions,
    private readonly worker: SagaOrchestrationWorker,
  ) {}

  async create(input: RefundInput, context: GrpcCallContext) {
    const result = await this.payments.createRefund(input, context);

    if (result.refund) {
      await this.start(result.refund.bookingId, result.refund.refundId);
    }

    return result;
  }

  private async start(bookingId: string, refundId: string) {
    const runId = await this.sagas.service.start(
      this.sagas.refund,
      { bookingId, refundId },
      {
        references: await this.receipts.references(bookingId),
        idempotency: { subject: bookingId, key: refundId },
      },
    );

    await this.worker.runIfDue(runId);
  }

  async apply(event: RefundChangedDto, { key, metadata }: KafkaMessageContext) {
    if (metadata.source !== 'payment' || key !== event.bookingId) {
      return;
    }

    if (!event.voided && !event.historyOnly) {
      return this.start(event.bookingId, event.refundId);
    }

    const receipt = await this.payments.getRefund(
      event.refundId,
      metadata.processId,
    );

    if (
      !receipt ||
      receipt.bookingId !== event.bookingId ||
      receipt.refundId !== event.refundId ||
      receipt.amount !== event.amount ||
      Boolean(receipt.voidedAt) !== event.voided
    ) {
      return;
    }

    await this.sagas.refund.sync(
      receipt,
      metadata.processId,
      event.historyOnly,
    );
  }
}
