import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { TransactionRepository } from '@payment/transaction/repositories/transaction.repository';

@Injectable()
export class PaymentExpiryWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PaymentExpiryWorker.name);
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;

  constructor(private readonly transactions: TransactionRepository) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.pending ??= this.transactions
        .expireDue()
        .catch((error: unknown) =>
          this.logger.error('Could not expire payments', error),
        )
        .finally(() => {
          this.pending = undefined;
        });
    }, 1000).unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.pending;
  }
}
