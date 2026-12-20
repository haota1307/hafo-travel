import { Controller } from '@nestjs/common';

import type {
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { KafkaEvent, type KafkaMessageContext } from '@common/kafka';

import { cancelledV2, succeeded } from '@booking/reservation/payment-topics';
import { BookingReceiptService } from '@booking/reservation/services/booking-receipt.service';

@Controller()
export class PaymentConsumer {
  constructor(private readonly receipts: BookingReceiptService) {}

  @KafkaEvent(succeeded)
  receive(event: PaymentSucceededDto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }

  @KafkaEvent(cancelledV2)
  voidCash(event: PaymentCancelledV2Dto, context: KafkaMessageContext) {
    return this.receipts.apply(event, context);
  }
}
