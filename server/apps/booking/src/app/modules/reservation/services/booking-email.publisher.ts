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
  type EmailLookup,
  type PreparedEmail,
} from '@common/interfaces/grpc/notification/v1/notification';
import type { EmailResult } from '@common/interfaces/kafka/email.dto';
import { KafkaService, sendEmail } from '@common/kafka';
import { retryDelay } from '@common/utils/outbox-worker.util';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';

import { OutboxWorker } from '@common/utils/outbox-worker.util';
import { requestGrpcData } from '@common/utils/rpc.util';

import { REFUND_RECORDED_EMAIL } from '@booking/reservation/domain/booking-email';
import {
  BookingEmailOutboxRepository,
  type BookingEmailEntry,
} from '@booking/reservation/repositories/booking-email-outbox.repository';

const DELIVERY_WINDOW_MS = 23 * 60 * 60_000;

@Injectable()
export class BookingEmailPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingEmailPublisher.name);
  private readonly worker: OutboxWorker<BookingEmailEntry, void>;
  private readonly publicOrigin: string;
  private identity: IdentityServiceClient;

  private payments: PaymentServiceClient;

  constructor(
    private readonly repository: BookingEmailOutboxRepository,
    configuration: ConfigService,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
    private readonly kafka: KafkaService,
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly paymentClient: ClientGrpc,
  ) {
    this.publicOrigin = configuration.getOrThrow<string>('AUTH_PUBLIC_ORIGIN');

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
      deliver: (entry) =>
        this.kafka.sendCommand(
          sendEmail,
          { requestId: entry.id, source: 'booking', kind: 'booking' },
          {
            key: entry.id,
            messageId: entry.leaseToken,
            processId: entry.processId,
          },
        ),
      complete: () => Promise.resolve(),
      fail: (entry) =>
        this.repository.retry(
          entry,
          entry.attempts,
          new Date(Date.now() + 5000),
        ),
      classifyError: () => ({ code: 'broker' }),
    });
  }

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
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

  async accept({ requestId, status }: EmailResult, leaseToken: string) {
    const entry = await this.repository.current(requestId, leaseToken);

    if (!entry) {
      return;
    }
    if (status === 'retry') {
      await this.repository.retry(
        entry,
        entry.attempts + 1,
        new Date(Date.now() + retryDelay(entry.attempts + 1)),
      );

      return;
    }

    await this.repository.finish(
      entry,
      status === 'expired' ? 'failed' : status,
    );
  }

  async prepare({
    requestId,
    leaseToken,
  }: EmailLookup): Promise<PreparedEmail> {
    const entry = await this.repository.current(requestId, leaseToken);

    if (!entry || entry.leaseExpiresAt.getTime() <= Date.now()) {
      return { status: 'lost' };
    }
    if (entry.refundNoticeSent === false) {
      return { status: 'skipped' };
    }

    if (
      entry.deliveryExpiresAt &&
      entry.deliveryExpiresAt.getTime() <= Date.now()
    ) {
      return { status: 'failed' };
    }

    if (!(await this.repository.hasLinkedOwner(entry))) {
      return { status: 'skipped' };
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
      return { status: 'skipped' };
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

    if (entry.eventKey.startsWith(REFUND_RECORDED_EMAIL)) {
      const refundId = entry.eventKey.slice(REFUND_RECORDED_EMAIL.length);
      const refund = await requestGrpcData(
        this.payments.getRefund,
        { refundId },
        context,
      );

      if (refund.bookingId !== bookingId || refund.voidedAt) {
        return { status: 'skipped' };
      }
    }

    const result = await this.repository.beginSend(
      entry,
      request,
      deadline,
      payment,
    );

    return result === 'ready'
      ? { status: result, request }
      : { status: result };
  }
}
