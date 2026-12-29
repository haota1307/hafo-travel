import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  NOTIFICATION_SERVICE_NAME,
  type NotificationServiceClient,
} from '@common/interfaces/grpc/notification/v1/notification';
import { normalizeError } from '@common/utils/error.util';
import { OutboxWorker } from '@common/utils/outbox-worker.util';
import { requestGrpcData } from '@common/utils/rpc.util';

import { departureNoticeUsesMeeting } from '@booking/departure-operations/domain/departure-notification';
import {
  DepartureNotificationsRepository,
  type DepartureNotificationEntry,
} from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';

@Injectable()
export class DepartureNotificationsPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private notification: NotificationServiceClient;
  private readonly worker: OutboxWorker<
    DepartureNotificationEntry,
    boolean | undefined
  >;

  constructor(
    private readonly repository: DepartureNotificationsRepository,
    private readonly policy: DepartureNotificationPolicy,
    @Inject(GRPC_SERVICES.NOTIFICATION_SERVICE)
    private readonly notificationClient: ClientGrpc,
  ) {
    this.worker = new OutboxWorker({
      name: 'departure notification',
      logger: new Logger(DepartureNotificationsPublisher.name),
      claim: (now, lease) => this.repository.claim(now, lease),
      deliver: (entry) => this.deliver(entry),
      complete: () => Promise.resolve(),
      fail: (entry, failure) =>
        this.repository.fail(entry, failure.attempt, failure.retryAt),
      classifyError: (error) => {
        const { statusCode } = normalizeError(error);

        return {
          code: statusCode,
          permanent:
            statusCode < 500 && ![408, 425, 429, 499].includes(statusCode),
        };
      },
      maxAttempts: 5,
    });
  }

  onModuleInit() {
    this.notification =
      this.notificationClient.getService<NotificationServiceClient>(
        NOTIFICATION_SERVICE_NAME,
      );
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  private deliver(entry: DepartureNotificationEntry) {
    return this.repository.deliver(entry, async (manager) => {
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

      const { emailId } = await requestGrpcData(
        this.notification.sendEmail,
        {
          to: prepared.recipient,
          subject:
            resolveAtDelivery || automatic ? prepared.subject : entry.subject,
          text: resolveAtDelivery || automatic ? prepared.text : entry.text,
          html: 'html' in prepared ? prepared.html : undefined,
          idempotencyKey: 'departure-notification/' + entry.id,
        },
        context,
      );

      if (!emailId) {
        throw new Error('Departure notification was not acknowledged');
      }

      return 'sent';
    });
  }
}
