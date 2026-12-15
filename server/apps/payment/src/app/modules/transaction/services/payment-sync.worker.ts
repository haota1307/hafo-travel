import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { PaymentSyncService } from '@payment/transaction/services/payment-sync.service';

@Injectable()
export class PaymentSyncWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private readonly logger = new Logger(PaymentSyncWorker.name);

  constructor(
    private readonly config: ConfigService,
    private readonly service: PaymentSyncService,
  ) {}

  async onApplicationBootstrap() {
    const provider =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');

    if (provider.mode === 'mock') {
      return;
    }

    const account = [
      provider.mode,
      provider.bankCode,
      provider.accountNumber,
    ].join(':');

    await this.service.activate(account);

    this.timer = setInterval(() => {
      if (!this.running) {
        this.running = this.service
          .poll(account)
          .catch(() => this.logger.error('Payment history sync failed'))
          .finally(() => {
            this.running = undefined;
          });
      }
    }, provider.syncIntervalMs);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
}
