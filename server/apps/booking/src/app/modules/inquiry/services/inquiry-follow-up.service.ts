import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { BookingClock } from '@booking/common/booking-clock';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';

@Injectable()
export class InquiryFollowUpService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(InquiryFollowUpService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;

  constructor(
    private readonly inquiries: InquiryRepository,
    private readonly clock: BookingClock,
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
      this.running = this.inquiries
        .remindDue(this.clock.now())
        .catch((error: unknown) =>
          this.logger.error('Could not schedule inquiry follow-ups', error),
        )
        .finally(() => this.schedule(5000));
    }, delay).unref();
  }
}
