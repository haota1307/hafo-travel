import { Controller } from '@nestjs/common';

import type {
  PaymentCancelledDto,
  PaymentExpiredDto,
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
  RefundChangedDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { KafkaEvent, type KafkaMessageContext } from '@common/kafka';

import {
  cancelled,
  expired,
  reconciled,
  reconciliationRequired,
  cancelledV2,
  refundChanged,
  succeeded,
} from '@booking/reservation/payment-topics';
import { BookingReceiptService } from '@booking/reservation/services/booking-receipt.service';
import { BookingRefundService } from '@booking/reservation/services/booking-refund.service';

@Controller()
export class PaymentConsumer {
  constructor(
    private readonly receipts: BookingReceiptService,
    private readonly refunds: BookingRefundService,
  ) {}

  @KafkaEvent(reconciliationRequired)
  review(
    event: PaymentReconciliationRequiredDto,
    context: KafkaMessageContext,
  ) {
    return this.receipts.review(event, context);
  }

  @KafkaEvent(reconciled)
  reviewed(event: PaymentReconciledDto, context: KafkaMessageContext) {
    return this.receipts.review(event, context);
  }

  @KafkaEvent(succeeded)
  receive(event: PaymentSucceededDto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }

  @KafkaEvent(cancelledV2)
  cancel(event: PaymentCancelledV2Dto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }

  @KafkaEvent(cancelled)
  cancelled(event: PaymentCancelledDto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }

  @KafkaEvent(expired)
  expired(event: PaymentExpiredDto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }

  @KafkaEvent(refundChanged)
  refundChanged(event: RefundChangedDto, { metadata }: KafkaMessageContext) {
    return this.refunds.apply(event, metadata);
  }
}
