import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

@Injectable()
export class BookingHoldExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingHoldExpiryService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private running?: Promise<void>;

  constructor(private readonly bookings: ReservationRepository) {}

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
      this.running = this.bookings
        .expire()
        .catch((error: unknown) => {
          this.logger.error('Booking hold expiration failed', error);
        })
        .finally(() => this.schedule(1000));
    }, delay);
    this.timer.unref();
  }
}
