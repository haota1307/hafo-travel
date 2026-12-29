import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { RedisProvider } from '@common/configuration/redis.config';
import {
  NOTIFICATION_HEARTBEAT_MS,
  NOTIFICATION_UPDATES_CHANNEL,
} from '@common/constants/notification.constants';

@Injectable()
export class NotificationPublisher implements OnModuleDestroy {
  private readonly timer: NodeJS.Timeout;
  private missedUpdate = false;
  private readonly redis: Redis;
  private readonly logger = new Logger(NotificationPublisher.name);

  constructor(provider: RedisProvider) {
    this.redis = provider.createClient({
      commandTimeout: 1000,
      enableOfflineQueue: false,
      autoResendUnfulfilledCommands: false,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('error', () =>
      this.logger.warn('Notification updates unavailable'),
    );
    const heartbeat = () => {
      if (this.redis.status === 'ready') {
        void this.heartbeat();
      }
    };
    this.redis.on('ready', heartbeat);
    this.timer = setInterval(heartbeat, NOTIFICATION_HEARTBEAT_MS).unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async heartbeat() {
    const refresh = this.missedUpdate;
    this.missedUpdate = false;

    try {
      await this.redis.publish(
        NOTIFICATION_UPDATES_CHANNEL,
        JSON.stringify({ heartbeat: true, refresh }),
      );
    } catch {
      this.missedUpdate = true;
    }
  }

  async publish(userIds: string[], createdId?: string) {
    if (!userIds.length) {
      return;
    }

    try {
      await this.redis.publish(
        NOTIFICATION_UPDATES_CHANNEL,
        JSON.stringify({ userIds, createdId }),
      );
    } catch {
      this.missedUpdate = true;
      this.logger.warn('Could not publish notification update');
    }
  }
}
