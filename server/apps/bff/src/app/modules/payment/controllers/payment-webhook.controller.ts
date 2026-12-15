import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Inject,
  type OnModuleInit,
  Post,
  Res,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpcData } from '@common/utils/rpc.util';

@ApiTags('Payments')
@Controller('payments/webhooks')
export class PaymentWebhookController implements OnModuleInit {
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  @Post('sepay')
  @Authorization({ secured: false })
  @ApiOperation({ summary: 'Receive a signed bank transfer notification' })
  async receive(
    @Body() rawBody: unknown,
    @Headers('x-sepay-timestamp') timestamp: string,
    @Headers('x-sepay-signature') signature: string,
    @ProcessId() processId: string,
    @Res() response: Response,
  ) {
    if (!Buffer.isBuffer(rawBody)) {
      throw new BadRequestException('Expected JSON webhook');
    }

    const result = await requestGrpcData(
      this.payments.receiveWebhook,
      { rawBody, timestamp, signature },
      { processId },
    );

    response.status(200).json(result);
  }
}
