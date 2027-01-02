import { Controller } from '@nestjs/common';
import {
  KafkaCommand,
  KafkaService,
  adjustPayment,
  paymentAdjusted,
  type KafkaMessageContext,
} from '@common/kafka';
import type { PaymentAdjustment } from '@common/interfaces/kafka/payment-adjustment.dto';
import { PaymentAdjustmentService } from '@payment/transaction/services/payment-adjustment.service';

@Controller()
export class PaymentAdjustmentConsumer {
  constructor(
    private readonly adjustments: PaymentAdjustmentService,
    private readonly kafka: KafkaService,
  ) {}

  @KafkaCommand(adjustPayment, { retry: { maxAttempts: 1 } })
  async receive(command: PaymentAdjustment, context: KafkaMessageContext) {
    if (
      context.metadata.source !== 'booking' ||
      command.bookingId !== context.key ||
      command.commandId !== context.metadata.messageId
    ) {
      throw new Error('Invalid adjustment key');
    }

    const results = await this.adjustments.apply(command);

    for (const result of results) {
      await this.kafka.publish(paymentAdjusted, result, {
        key: result.bookingId,
        processId: result.processId,
        correlationId: result.commandId,
      });
    }
  }
}
