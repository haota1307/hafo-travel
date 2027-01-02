import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { ModuleRef } from '@nestjs/core';
import type { ClientGrpc } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import type {
  EmailCommand,
  EmailResult,
} from '@common/interfaces/kafka/email.dto';
import type { EmailLookup } from '@common/interfaces/grpc/notification/v1/notification';
import { KafkaService, type KafkaMessageContext } from '@common/kafka';
import { EmailConsumer } from '@notification/consumers/email.consumer';
import type { InboxDatabase } from '@notification/repositories/inbox-database';
import { ConfigService } from '@nestjs/config';
import { from, of } from 'rxjs';

import { BookingEmailOutboxRepository } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { BookingEmailPublisher } from '@booking/reservation/services/booking-email.publisher';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { SendEmailRequest } from '@common/interfaces/grpc/notification/v1/notification';

import { NotificationService } from '@notification/services/notification.service';

export function bookingEmailFixture(loseFirstResponse = false) {
  const commands: EmailCommand[] = [];
  const returned = new Set<string>();
  const emails = new Map<string, SendEmailRequest>();
  const attempts: SendEmailRequest[] = [];
  const origin = 'https://travel.example.test';
  const accountEmail = 'account-owner@example.test';
  const otherAccountEmail = 'other-account@example.test';
  const configuration = new ConfigService({
    AUTH_PUBLIC_ORIGIN: origin,
    EMAIL_CONFIG: { API_KEY: 'test-key', FROM: 'sender@example.test' },
  });
  const notification = new NotificationService(configuration);
  const fetchOriginal = global.fetch;
  let ownerLookup: (() => Promise<void>) | undefined;

  function pauseNextOwnerLookup() {
    let markStarted!: () => void;
    let resume!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const resumed = new Promise<void>((resolve) => {
      resume = resolve;
    });

    ownerLookup = () => {
      markStarted();

      return resumed;
    };

    return { started, resume };
  }

  function start() {
    global.fetch = async (url, options) => {
      if (url !== 'https://api.resend.com/emails') {
        return fetchOriginal(url, options);
      }

      const id = new Headers(options?.headers).get('Idempotency-Key');

      if (!id) {
        throw new Error('Missing Notification idempotency key');
      }

      const { to, subject, text, html } = JSON.parse(String(options?.body));
      const request = { to, subject, text, html, idempotencyKey: id };
      attempts.push(request);

      if (!emails.has(id)) {
        emails.set(id, request);

        if (loseFirstResponse) {
          throw new Error('Lost provider response');
        }
      }

      return Response.json({ id });
    };
  }

  function close() {
    global.fetch = fetchOriginal;
  }

  const providers = [
    BookingEmailOutboxRepository,
    BookingEmailPublisher,
    {
      provide: KafkaService,
      inject: [ModuleRef, DataSource],
      useFactory: (ref: ModuleRef, db: DataSource) => {
        let ready: Promise<unknown> | undefined;
        const booking = {
          getService: () => ({
            prepareEmail: (request: EmailLookup) =>
              from(
                (request.kind === 'departure'
                  ? ref.get(DepartureNotificationsPublisher)
                  : ref.get(BookingEmailPublisher)
                ).prepare(request),
              ),
          }),
        } as unknown as ClientGrpc;
        const bus = {
          async sendCommand(
            topic: string,
            command: EmailCommand,
            metadata: KafkaMessageContext['metadata'],
          ) {
            commands.push(command);
            ready ??= db.query(
              'CREATE TABLE IF NOT EXISTS email_delivery(kind text, request_id text, lease_token uuid, fingerprint text, started_at timestamptz, attempts integer DEFAULT 0, status text, updated_at timestamptz, PRIMARY KEY(kind,request_id))',
            );
            await ready;
            const consumer = new EmailConsumer(
              { connect: async () => db } as InboxDatabase,
              notification,
              bus as unknown as KafkaService,
              booking,
              booking,
            );
            const context = {
              metadata: { ...metadata, source: 'booking' },
            } as KafkaMessageContext;
            await consumer.receive(command, context);
            const restarted = new EmailConsumer(
              { connect: async () => db } as InboxDatabase,
              notification,
              bus as unknown as KafkaService,
              booking,
              booking,
            );
            await restarted.receive(command, context);
          },
          publish: (
            topic: string,
            result: EmailResult,
            { causationId }: { causationId: string },
          ) =>
            result.status === 'sent' && !returned.has(result.requestId)
              ? returned.add(result.requestId)
              : (result.kind === 'departure'
                  ? ref.get(DepartureNotificationsPublisher)
                  : ref.get(BookingEmailPublisher)
                ).accept(result, causationId),
        };

        return bus;
      },
    },
    { provide: ConfigService, useValue: configuration },
    {
      provide: GRPC_SERVICES.IDENTITY_SERVICE,
      useValue: {
        getService: () => ({
          listDepartureOperators: () =>
            of({
              items: [{ userId: '123456781234567812345678', name: 'Lan' }],
            }),
          getUserById: ({ userId }: { userId: string }) => {
            const response = {
              user: {
                userId,
                email:
                  userId === 'customer-a' ? accountEmail : otherAccountEmail,
              },
            };
            const paused = ownerLookup;
            ownerLookup = undefined;

            if (paused) {
              return from(paused().then(() => response));
            }

            return of(response);
          },
        }),
      },
    },
    {
      provide: GRPC_SERVICES.PAYMENT_SERVICE,
      useValue: {
        getService: () => ({
          getBookingCollections: () => {
            throw new Error('Unexpected Payment request without collections');
          },
        }),
      },
    },
  ];

  return {
    commands,
    emails,
    attempts,
    providers,
    origin,
    accountEmail,
    otherAccountEmail,
    pauseNextOwnerLookup,
    start,
    close,
  };
}
