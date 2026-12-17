import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { PaymentHistoryService } from '@payment/provider/services/payment-history.service';
import { PaymentWebhookService } from '@payment/provider/services/payment-webhook.service';
import {
  BankTransferProvider,
  ProviderService,
} from '@payment/provider/services/provider.service';

@Module({
  providers: [
    PaymentWebhookService,
    PaymentHistoryService,
    {
      provide: ProviderService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider =
          config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');
        const qrUrl =
          provider.mode === 'mock'
            ? 'https://qr.example.test/mock'
            : 'https://vietqr.app/img';

        return new BankTransferProvider(provider, qrUrl);
      },
    },
  ],
  exports: [ProviderService, PaymentWebhookService, PaymentHistoryService],
})
export class ProviderModule {}
