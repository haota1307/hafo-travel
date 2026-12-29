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
import { departureCode } from '@booking/departure/repositories/departure.expression';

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

  private async remindDue() {
    const now = this.clock.now();

    await this.database.transaction(async (manager) => {
      const due = await manager.query<
        {
          id: string;
          departureId: string;
          code: string;
          operatorId: string;
          kind: string;
          dueDate: string;
          stage: number;
        }[]
      >(
        `WITH current_day AS (SELECT ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh') AS local_time)
          SELECT task.id,task.departure_id AS "departureId",${departureCode} AS code,task.operator_id AS "operatorId",task.kind,task.due_date::text AS "dueDate",schedule.stage
          FROM departure_tasks task JOIN departures departure ON departure.id=task.departure_id
          CROSS JOIN current_day CROSS JOIN LATERAL (SELECT least(3,local_time::date-task.due_date+2) AS stage) schedule
          WHERE task.status<>'completed' AND task.reminded_stage<3 AND task.due_date<=local_time::date+1 AND local_time::time>=time '08:00'
           AND departure.deleted_at IS NULL AND task.reminded_stage<schedule.stage
          ORDER BY task.due_date,task.id LIMIT 100 FOR UPDATE OF task SKIP LOCKED`,
        [now],
      );

      for (const task of due) {
        await manager.query(
          'UPDATE departure_tasks SET reminded_stage=$2 WHERE id=$1',
          [task.id, task.stage],
        );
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
