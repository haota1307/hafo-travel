import { ConfigService } from '@nestjs/config';
import { from, of } from 'rxjs';

import { BookingEmailOutboxRepository } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { BookingEmailPublisher } from '@booking/reservation/services/booking-email.publisher';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { SendEmailRequest } from '@common/interfaces/grpc/notification/v1/notification';
import { grpcCallContext } from '@common/utils/rpc.util';
import { NotificationService } from '@notification/services/notification.service';

export function bookingEmailFixture(loseFirstResponse = false) {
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
    {
      provide: GRPC_SERVICES.NOTIFICATION_SERVICE,
      useValue: {
        getService: () => ({
          sendEmail: (
            request: SendEmailRequest,
            metadata: Parameters<typeof grpcCallContext>[0],
          ) => from(notification.sendEmail(request, grpcCallContext(metadata))),
        }),
      },
    },
  ];

  return {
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
