import { Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { RedisProvider } from '@common/configuration/redis.config';
import { BOOKING_PAYMENT_UPDATES_CHANNEL } from '@common/constants/booking-payment.constants';

@Injectable()
export class BookingPaymentUpdatesService {
  private readonly logger = new Logger(BookingPaymentUpdatesService.name);
  private readonly redis: Redis;

  constructor(redis: RedisProvider) {
    this.redis = redis.createClient({
      lazyConnect: true,
      commandTimeout: 1000,
      maxRetriesPerRequest: 1,
    });
  }

  async publish(bookingId: string) {
    try {
      await this.redis.publish(
        BOOKING_PAYMENT_UPDATES_CHANNEL,
        bookingId.toLowerCase(),
      );
    } catch {
      this.logger.warn('Could not publish the booking payment update');
    }
  }
}
