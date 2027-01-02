import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type {
  EmailLookup,
  PreparedEmail,
} from '@common/interfaces/grpc/notification/v1/notification';
import type { EmailResult } from '@common/interfaces/kafka/email.dto';
import { KafkaService, sendEmail } from '@common/kafka';
import { OutboxWorker, retryDelay } from '@common/utils/outbox-worker.util';
import { departureNoticeUsesMeeting } from '@booking/departure-operations/domain/departure-notification';
import {
  DepartureNotificationsRepository,
  type DepartureNotificationEntry,
} from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';

@Injectable()
export class DepartureNotificationsPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker: OutboxWorker<DepartureNotificationEntry, void>;

  constructor(
    private readonly repository: DepartureNotificationsRepository,
    private readonly policy: DepartureNotificationPolicy,
    private readonly kafka: KafkaService,
  ) {
    this.worker = new OutboxWorker({
      name: 'departure notification',
      logger: new Logger(DepartureNotificationsPublisher.name),
      claim: (now, lease) => this.repository.claim(now, lease),
      deliver: (entry) =>
        this.kafka.sendCommand(
          sendEmail,
          { requestId: entry.id, source: 'booking', kind: 'departure' },
          {
            key: entry.id,
            messageId: entry.leaseToken,
            processId: entry.processId,
          },
        ),
      complete: () => Promise.resolve(),
      fail: (entry) =>
        this.repository.fail(
          entry,
          entry.attempts,
          new Date(Date.now() + 5000),
        ),
      classifyError: () => ({ code: 'broker' }),
    });
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  async accept(result: EmailResult, leaseToken: string) {
    const entry = await this.repository.current(result.requestId, leaseToken);

    if (!entry) {
      return;
    }
    if (result.status === 'retry') {
      const attempt = entry.attempts + 1;
      await this.repository.fail(
        entry,
        attempt,
        attempt < 5 ? new Date(Date.now() + retryDelay(attempt)) : null,
      );

      return;
    }

    await this.repository.finish(
      entry,
      result.status === 'sent'
        ? 'sent'
        : result.status === 'skipped'
          ? 'cancelled'
          : 'failed',
    );
  }

  async prepare({
    requestId,
    leaseToken,
  }: EmailLookup): Promise<PreparedEmail> {
    const entry = await this.repository.current(requestId, leaseToken);

    if (!entry) {
      return { status: 'lost' };
    }

    let request: PreparedEmail['request'];
    await this.repository.deliver(entry, async (manager) => {
      const automatic = entry.kind === 'automatic_reminder';
      const expired = () =>
        entry.deliveryExpiresAt &&
        entry.deliveryExpiresAt.getTime() <= Date.now();

      if (!automatic && expired()) {
        return 'failed';
      }

      const departure = await this.repository.getDeparture(
        manager,
        entry.departureId,
      );
      const cancellation = entry.kind === 'departure_cancelled';
      const resolveAtDelivery = cancellation || entry.kind === 'thank_you';
      const booking = cancellation
        ? await this.repository.cancellationBooking(
            manager,
            entry.departureId,
            entry.bookingId,
          )
        : (
            await this.repository.bookings(
              manager,
              entry.departureId,
              [entry.bookingId],
              entry.kind === 'missing_passengers',
              entry.reviewInvited,
            )
          )[0];

      if (
        !departure ||
        !booking ||
        (departureNoticeUsesMeeting(entry.kind) &&
          departure.meetingRevision !== entry.meetingRevision)
      ) {
        return 'cancelled';
      }

      if (automatic) {
        const state = await this.repository.automaticReminderState(
          manager,
          entry.departureId,
          entry.bookingId,
          entry.id,
        );

        if (state !== 'ready') {
          return state === 'deferred' ? 'deferred' : 'cancelled';
        }

        if (expired()) {
          return 'failed';
        }
      }

      const context = {
        processId: entry.processId,
        deadline: entry.leaseExpiresAt,
      };
      const prepared = await this.policy.prepare(
        entry.kind,
        departure,
        booking,
        entry.note,
        context,
      );

      if (resolveAtDelivery && !prepared?.recipient) {
        return 'failed';
      }
      if (
        !prepared?.recipient ||
        (!resolveAtDelivery && prepared.fingerprint !== entry.fingerprint)
      ) {
        return 'cancelled';
      }

      if (
        automatic &&
        (await this.repository.automaticReminderState(
          manager,
          entry.departureId,
          entry.bookingId,
          entry.id,
        )) !== 'ready'
      ) {
        return 'cancelled';
      }

      if (resolveAtDelivery) {
        entry.recipient = prepared.recipient;
      }

      request = {
        to: prepared.recipient,
        subject:
          resolveAtDelivery || automatic ? prepared.subject : entry.subject,
        text: resolveAtDelivery || automatic ? prepared.text : entry.text,
        html: 'html' in prepared ? prepared.html : undefined,
        idempotencyKey: 'departure-notification/' + entry.id,
      };

      return 'ready';
    });

    return request ? { status: 'ready', request } : { status: 'lost' };
  }
}
