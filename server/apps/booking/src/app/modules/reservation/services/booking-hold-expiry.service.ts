import {
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';

@Injectable()
export class BookingHoldExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingHoldExpiryService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private running?: Promise<void>;

  constructor(
    private readonly expiry: BookingExpiryRepository,
    @Optional() private readonly payments?: BookingPaymentService,
  ) {}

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
        .then(() =>
          this.payments?.syncRevisions({ deadline: Date.now() + 1000 }),
        )
        .catch((error: unknown) => {
          this.logger.error('Booking hold expiration failed', error);
        })
        .finally(() => this.schedule(1000));
    }, delay);
    this.timer.unref();
  }
}
