import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type ReceiveWebhookRequest,
} from '@common/interfaces/grpc/payment/v1/payment';

import { PaymentSyncService } from '@payment/transaction/services/payment-sync.service';

@Controller()
export class PaymentWebhookController {
  constructor(private readonly sync: PaymentSyncService) {}

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.RECEIVE_WEBHOOK)
  async receiveWebhook(
    @Payload() request: ReceiveWebhookRequest,
    @ProcessId() processId: string,
  ) {
    await this.sync.receiveWebhook(request, processId);

    return { success: true };
  }
}
