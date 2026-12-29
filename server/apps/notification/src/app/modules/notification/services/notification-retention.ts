import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InboxDatabase } from '@notification/repositories/inbox-database';

@Injectable()
export class NotificationClock {
  readonly interval = 60 * 60 * 1000;

  now() {
    return new Date();
  }
}

@Injectable()
export class NotificationRetention
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationRetention.name);
  private running?: Promise<void>;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly clock: NotificationClock,
    private readonly config: ConfigService,
    private readonly database: InboxDatabase,
  ) {}

  onApplicationBootstrap() {
    const cleanup = () => {
      if (!this.running) {
        this.running = this.removeExpired()
          .catch((error: unknown) =>
            this.logger.error('Could not remove expired notifications', error),
          )
          .finally(() => {
            this.running = undefined;
          });
      }
    };

    cleanup();
    this.timer = setInterval(cleanup, this.clock.interval).unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  private async removeExpired() {
    const days = this.config.get<number>('NOTIFICATION_RETENTION_DAYS') ?? 180;
    const cutoff = new Date(this.clock.now().getTime() - days * 86400000);
    const connection = await this.database.connect();

    await connection.transaction(async (manager) => {
      await manager.query(
        'UPDATE notification_rollout SET enabled_at=GREATEST(enabled_at,$1)',
        [cutoff],
      );
      await manager.query('DELETE FROM notifications WHERE occurred_at < $1', [
        cutoff,
      ]);
    });
  }
}
