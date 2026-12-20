import { Module, type INestApplication } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { raw } from 'express';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { PaymentCancellationController } from '@bff/payment/controllers/payment-cancellation.controller';
import { PaymentReadController } from '@bff/payment/controllers/payment-read.controller';
import { PaymentReconciliationController } from '@bff/payment/controllers/payment-reconciliation.controller';
import { PaymentSyncController } from '@bff/payment/controllers/payment-sync.controller';
import { PaymentWebhookController } from '@bff/payment/controllers/payment-webhook.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.PAYMENT_SERVICE)]),
  ],
  controllers: [
    PaymentWebhookController,
    PaymentCancellationController,
    PaymentReadController,
    PaymentReconciliationController,
    PaymentSyncController,
  ],
})
export class PaymentModule {}

export function registerPaymentWebhookParser(
  app: INestApplication,
  globalPrefix: string,
) {
  const prefix = globalPrefix.replace(/^\/+|\/+$/g, '');

  app.use(
    (prefix ? '/' + prefix : '') + '/payments/webhooks/sepay',
    raw({ type: 'application/json', inflate: false }),
  );
}
