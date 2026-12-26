import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import {
  BehaviorSubject,
  filter,
  interval,
  map,
  merge,
  Subject,
  takeUntil,
  timer,
} from 'rxjs';

import { RedisProvider } from '@common/configuration/redis.config';
import { BOOKING_PAYMENT_UPDATES_CHANNEL } from '@common/constants/booking-payment.constants';

@Injectable()
export class CustomerPaymentEventsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(CustomerPaymentEventsService.name);
  private readonly redis: Redis;
  private readonly availability = new BehaviorSubject(false);
  private readonly updates = new Subject<string>();
  private readonly shutdown = new Subject<void>();

  constructor(redis: RedisProvider) {
    this.redis = redis.createClient({
      lazyConnect: true,
      autoResubscribe: false,
      autoResendUnfulfilledCommands: false,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('ready', () => void this.subscribe());
    this.redis.on('close', () => this.availability.next(false));
    this.redis.on('message', (channel, bookingId) => {
      if (channel === BOOKING_PAYMENT_UPDATES_CHANNEL) {
        this.updates.next(bookingId);
      }
    });
  }

  onModuleInit() {
    void this.redis.connect().catch(() => {
      this.logger.warn('Could not connect to booking payment updates');
    });
  }

  onModuleDestroy() {
    this.shutdown.next();
    this.shutdown.complete();
  }

  watch(bookingId: string, lifetimeMs: number) {
    return merge(
      this.availability.pipe(
        map((available) =>
          available
            ? 'event: ready\ndata: {}\n\n'
            : 'event: unavailable\ndata: {}\n\n',
        ),
      ),
      this.updates.pipe(
        filter((id) => id === bookingId),
        map(() => 'event: payment-updated\ndata: {}\n\n'),
      ),
      interval(15_000).pipe(map(() => ': keep-alive\n\n')),
    ).pipe(takeUntil(merge(this.shutdown, timer(lifetimeMs))));
  }

  private async subscribe() {
    try {
      await this.redis.subscribe(BOOKING_PAYMENT_UPDATES_CHANNEL);
      this.availability.next(this.redis.status === 'ready');
    } catch {
      this.logger.warn('Could not subscribe to booking payment updates');
      this.redis.disconnect(true);
    }
  }
}
