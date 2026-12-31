import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InboxRepository } from '@notification/repositories/inbox.repository';

const MILLISECONDS_PER_DAY = 86_400_000;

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
    private readonly inbox: InboxRepository,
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
    const days = this.config.getOrThrow<number>('NOTIFICATION_RETENTION_DAYS');
    const cutoff = new Date(
      this.clock.now().getTime() - days * MILLISECONDS_PER_DAY,
    );

    await this.inbox.removeExpired(cutoff);
  }
}
