import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';

@Injectable()
export class BookingHoldExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingHoldExpiryService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private running?: Promise<void>;

  constructor(private readonly expiry: BookingExpiryRepository) {}

  onApplicationBootstrap() {
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private schedule(delay: number) {
    if (this.stopped) {
      return;
    }

    this.timer = setTimeout(() => {
      this.running = this.expiry
        .expire()
        .catch((error: unknown) => {
          this.logger.error('Booking hold expiration failed', error);
        })
        .finally(() => this.schedule(1000));
    }, delay);
    this.timer.unref();
  }
}
