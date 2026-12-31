import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { BookingClock } from '@booking/common/booking-clock';
import { DataSource } from 'typeorm';
import {
  enqueueNotification,
  nextNotificationVersion,
} from '@common/notification-delivery/postgres';
import {
  lockDueTaskReminders,
  markTaskReminded,
} from '@booking/departure-operations/repositories/departure-task.repository';

@Injectable()
export class DepartureTaskRemindersService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(DepartureTaskRemindersService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;

  constructor(
    private readonly database: DataSource,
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
      this.running = this.remindDue()
        .catch((error: unknown) =>
          this.logger.error(
            'Could not schedule departure task reminders',
            error,
          ),
        )
        .finally(() => this.schedule(5000));
    }, delay).unref();
  }

  async remindDue() {
    const now = this.clock.now();

    await this.database.transaction(async (manager) => {
      const due = await lockDueTaskReminders(manager, now);

      for (const task of due) {
        await markTaskReminded(manager, task);
        await enqueueNotification(manager, {
          type:
            task.stage === 1
              ? 'DEPARTURE_TASK_UPCOMING'
              : task.stage === 2
                ? 'DEPARTURE_TASK_DUE'
                : 'DEPARTURE_TASK_OVERDUE',
          priority: task.stage === 3 ? 'URGENT' : 'ATTENTION',
          occurredAt: now.toISOString(),
          occurrenceId: randomUUID(),
          assigneeUserId: task.operatorId,
          target: { kind: 'DEPARTURE_TASK', id: task.departureId },
          data: {
            departureCode: task.code,
            taskId: task.id,
            taskKind: task.kind,
            dueDate: task.dueDate,
          },
          work: {
            key: 'task:' + task.id,
            version: await nextNotificationVersion(manager),
            action: 'REMIND',
          },
        });
      }
    });
  }
}
