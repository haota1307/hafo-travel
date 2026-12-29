import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { getProcessId } from '@common/utils/string.util';

import { DepartureNotificationsRepository } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';

const batchSize = 20;
const pollDelayMs = 1000;

@Injectable()
export class AutomaticDepartureRemindersService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AutomaticDepartureRemindersService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private stopped = false;
  private cursor: string | null = null;

  constructor(
    private readonly database: DataSource,
    private readonly repository: DepartureNotificationsRepository,
    private readonly policy: DepartureNotificationPolicy,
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
      this.running = this.queueDue()
        .catch(() =>
          this.logger.error('Could not schedule departure reminders'),
        )
        .finally(() => this.schedule(pollDelayMs));
    }, delay).unref();
  }

  private async queueDue() {
    await Promise.all([
      this.repository.scheduleMeetingReminders(batchSize),
      this.queueEmails(),
    ]);
  }

  private async queueEmails() {
    const candidates = await this.repository.automaticReminderCandidates(
      this.cursor,
      batchSize,
    );

    for (const { departureId, bookingId } of candidates) {
      if (this.stopped) {
        return;
      }

      await this.queueReminder(departureId, bookingId).catch(() =>
        this.logger.error({
          message: 'Could not schedule a departure reminder',
          departureId,
          bookingId,
        }),
      );
    }

    this.cursor =
      candidates.length === batchSize
        ? (candidates.at(-1)?.bookingId ?? null)
        : null;
  }

  private queueReminder(departureId: string, bookingId: string) {
    return this.database.transaction(async (manager) => {
      await this.repository.lockDeparture(manager, departureId);

      if (
        (await this.repository.automaticReminderState(
          manager,
          departureId,
          bookingId,
        )) !== 'ready'
      ) {
        return;
      }

      const departure = await this.repository.getDeparture(
        manager,
        departureId,
      );
      const [booking] = await this.repository.bookings(manager, departureId, [
        bookingId,
      ]);

      if (!departure || !booking) {
        return;
      }

      const processId = getProcessId();
      const kind = 'automatic_reminder';
      const note = '';
      const prepared = await this.policy.prepare(
        kind,
        departure,
        booking,
        note,
        {
          processId,
          deadline: Date.now() + pollDelayMs,
        },
      );

      if (!prepared?.recipient) {
        return;
      }

      await this.repository.enqueue(manager, {
        ...prepared,
        recipient: prepared.recipient,
        departureId,
        departureCode: departure.code,
        kind,
        meetingRevision: departure.meetingRevision,
        note,
        actorUserId: null,
        processId,
      });
    });
  }
}
