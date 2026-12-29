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
import {
  NOTIFICATION_HEARTBEAT_MS,
  NOTIFICATION_UPDATES_CHANNEL,
} from '@common/constants/notification.constants';

@Injectable()
export class NotificationEventsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationEventsService.name);
  private readonly redis: Redis;
  private readonly availability = new BehaviorSubject(false);
  private timeout?: NodeJS.Timeout;
  private readonly updates = new Subject<{
    userIds: Set<string>;
    createdId?: string;
  }>();
  private readonly shutdown = new Subject<void>();

  constructor(redis: RedisProvider) {
    this.redis = redis.createClient({
      lazyConnect: true,
      autoResubscribe: false,
      autoResendUnfulfilledCommands: false,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('error', () => this.availability.next(false));
    this.redis.on('ready', () => void this.subscribe());
    this.redis.on('close', () => this.availability.next(false));
    this.redis.on('message', (channel, message) => {
      if (channel === NOTIFICATION_UPDATES_CHANNEL) {
        try {
          const { userIds, createdId, heartbeat, refresh } =
            JSON.parse(message);

          if (heartbeat === true) {
            clearTimeout(this.timeout);
            this.timeout = setTimeout(
              () => this.availability.next(false),
              NOTIFICATION_HEARTBEAT_MS * 3,
            ).unref();

            if (refresh || !this.availability.value) {
              this.availability.next(true);
            }

            return;
          }

          if (
            Array.isArray(userIds) &&
            (!createdId || typeof createdId === 'string')
          ) {
            this.updates.next({ userIds: new Set(userIds), createdId });
          }
        } catch {
          this.logger.warn('Invalid notification update');
        }
      }
    });
  }

  onModuleInit() {
    void this.redis.connect().catch(() => {
      this.logger.warn('Could not connect to notification updates');
    });
  }

  onModuleDestroy() {
    clearTimeout(this.timeout);
    this.shutdown.next();
    this.shutdown.complete();
  }

  watch(userId: string, lifetimeMs: number) {
    return merge(
      this.availability.pipe(
        map((available) =>
          available
            ? 'event: ready\ndata: ' + JSON.stringify({ userId }) + '\n\n'
            : 'event: unavailable\ndata: {}\n\n',
        ),
      ),
      this.updates.pipe(
        filter(({ userIds }) => userIds.has(userId)),
        map(
          ({ createdId }) =>
            'event: notifications-changed\ndata: ' +
            JSON.stringify({ createdId }) +
            '\n\n',
        ),
      ),
      interval(15_000).pipe(map(() => ': keep-alive\n\n')),
    ).pipe(takeUntil(merge(this.shutdown, timer(lifetimeMs))));
  }

  private async subscribe() {
    try {
      await this.redis.subscribe(NOTIFICATION_UPDATES_CHANNEL);
    } catch {
      this.logger.warn('Could not subscribe to notification updates');
      this.redis.disconnect(true);
    }
  }
}
