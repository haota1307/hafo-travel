import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  NOTIFICATION_SERVICE_NAME,
  type NotificationServiceClient,
} from '@common/interfaces/grpc/notification/v1/notification';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import { normalizeError } from '@common/utils/error.util';
import { OutboxWorker } from '@common/utils/outbox-worker.util';
import { requestGrpcData } from '@common/utils/rpc.util';

import { REFUND_RECORDED_EMAIL } from '@booking/reservation/domain/booking-email';
import {
  BookingEmailOutboxRepository,
  type BookingEmailEntry,
} from '@booking/reservation/repositories/booking-email-outbox.repository';

const DELIVERY_WINDOW_MS = 23 * 60 * 60_000;

type DeliveryResult = 'sent' | 'skipped' | 'failed' | 'lost';

@Injectable()
export class BookingEmailPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingEmailPublisher.name);
  private readonly worker: OutboxWorker<BookingEmailEntry, DeliveryResult>;
  private readonly publicOrigin: string;
  private identity: IdentityServiceClient;
  private notification: NotificationServiceClient;
  private payments: PaymentServiceClient;

  constructor(
    private readonly repository: BookingEmailOutboxRepository,
    configuration: ConfigService,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
    @Inject(GRPC_SERVICES.NOTIFICATION_SERVICE)
    private readonly notificationClient: ClientGrpc,
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly paymentClient: ClientGrpc,
  ) {
    this.publicOrigin =
      configuration.get<string>('AUTH_PUBLIC_ORIGIN') ||
      (process.env['NODE_ENV'] === 'production' ? '' : 'http://localhost:3000');

    this.worker = new OutboxWorker({
      name: 'booking email',
      logger: this.logger,
      prepare: async () => {
        await Promise.all([
          this.repository
            .scheduleInAppReminders((referenceId, processId) =>
              requestGrpcData(
                this.payments.getBookingCollections,
                { referenceId },
                { processId },
              ),
            )
            .catch((error: unknown) =>
              this.logger.error(
                'Could not schedule payment notifications',
                error,
              ),
            ),
          this.repository.scheduleReminders().catch((error: unknown) => {
            this.logger.error(
              'Could not schedule booking payment reminders',
              error,
            );
          }),
        ]);
      },
      claim: (now, lease) => this.repository.claim(now, lease),
      deliver: (entry) => this.deliver(entry),
      complete: (entry, result) => {
        if (result === 'lost') {
          return Promise.resolve();
        }

        if (result === 'failed') {
          this.logger.warn({
            entryId: entry.id,
            message: 'Email delivery window ended',
          });
        }

        return this.repository.finish(entry, result);
      },
      fail: (entry, failure) => {
        if (failure.retryAt) {
          return this.repository.retry(entry, failure.attempt, failure.retryAt);
        }

        return this.repository.finish(entry, 'failed', failure.attempt);
      },
      classifyError: (error) => {
        const { statusCode } = normalizeError(error);

        return {
          code: statusCode,
          permanent:
            statusCode < 500 && ![408, 425, 429, 499].includes(statusCode),
        };
      },
      warnAtAttempt: 5,
    });
  }

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
    this.notification =
      this.notificationClient.getService<NotificationServiceClient>(
        NOTIFICATION_SERVICE_NAME,
      );
    this.payments =
      this.paymentClient.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  private async deliver(entry: BookingEmailEntry): Promise<DeliveryResult> {
    if (entry.refundNoticeSent === false) {
      return 'skipped';
    }

    if (
      entry.deliveryExpiresAt &&
      entry.deliveryExpiresAt.getTime() <= Date.now()
    ) {
      return 'failed';
    }

    if (!(await this.repository.hasLinkedOwner(entry))) {
      return 'skipped';
    }

    const { processId, customerUserId, bookingId, locale } = entry;
    const context = { processId, deadline: entry.leaseExpiresAt };
    const { user } = await requestGrpcData(
      this.identity.getUserById,
      { userId: customerUserId, includePhoneNumber: false },
      context,
    );
    const email = user?.email.trim();

    if (
      user?.userId !== customerUserId ||
      !email ||
      (entry.request && entry.request.to !== email)
    ) {
      return 'skipped';
    }

    const request = entry.request ?? {
      to: email,
      subject: entry.subject,
      text: `${entry.body}\n\n${new URL(`/${locale}/account/bookings/${bookingId}`, this.publicOrigin).href}`,
      idempotencyKey: `booking-email/${entry.id}`,
    };
    const deadline =
      entry.deliveryExpiresAt ?? new Date(Date.now() + DELIVERY_WINDOW_MS);

    const payment = entry.requiresPaymentCheck
      ? await requestGrpcData(
          this.payments.getBookingCollections,
          { referenceId: bookingId },
          context,
        )
      : undefined;

    if (!entry.request && entry.eventKey.startsWith(REFUND_RECORDED_EMAIL)) {
      const refundId = entry.eventKey.slice(REFUND_RECORDED_EMAIL.length);
      const refund = await requestGrpcData(
        this.payments.getRefund,
        { refundId },
        context,
      );

      if (refund.bookingId !== bookingId || refund.voidedAt) {
        return 'skipped';
      }
    }

    const result = await this.repository.beginSend(
      entry,
      request,
      deadline,
      payment,
    );

    if (result !== 'ready') {
      return result;
    }

    const { emailId } = await requestGrpcData(
      this.notification.sendEmail,
      request,
      context,
    );

    if (!emailId) {
      throw new Error('Email delivery was not acknowledged');
    }

    return 'sent';
  }
}
