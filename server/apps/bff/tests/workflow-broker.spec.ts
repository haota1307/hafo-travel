import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import {
  KafkaModule,
  KafkaService,
  sendEmail,
  emailDeliveryResult,
} from '@common/kafka';
import { KafkaFixture, waitForKafka } from '@common/kafka-test/kafka-fixture';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { EmailSourceController } from '@booking/departure-operations/controllers/email-source.controller';
import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { InboxDatabase } from '@notification/repositories/inbox-database';
import { NotificationService } from '@notification/services/notification.service';
import { EmailConsumer } from '@notification/consumers/email.consumer';

jest.mock('@common/kafka', () =>
  jest
    .requireActual('@bff/test/fixtures/workflow-topics.fixture')
    .workflowTopics(),
);

describePostgres('Email through Kafka and source gRPC', () => {
  it('recovers booking confirmation when Notification starts after the order', async () => {
    const broker = new KafkaFixture();
    const groupId = 'notification-' + sendEmail.split('.')[0].slice(4);
    const topics = [
      sendEmail,
      emailDeliveryResult,
      sendEmail + '.' + groupId + '.dlt',
      emailDeliveryResult + '.' + broker.groupId() + '.dlt',
    ];
    const fixture = bookingFixture();
    const mailer = bookingEmailFixture(true);
    mailer.start();

    try {
      await fixture.initialize();
      await broker.admin.connect();
      await broker.admin.createTopics({
        topics: topics.map((topic) => ({
          topic,
          numPartitions: 1,
          replicationFactor: 1,
        })),
      });
      const db = fixture.postgres;
      const {
        EmailDelivery1798800000001,
      } = require('@notification/migrations/1798800000001-email-delivery.cjs');
      await new EmailDelivery1798800000001().up(db);
      await db.query(
        "INSERT INTO tour_locales(tour_id,locale,version,draft_page,published_page,published_at) VALUES ($1,'vi',1,'{}','{}',now())",
        [fixture.tourId],
      );
      const base = await fixture.start({
        now: () => new Date('2030-01-11T16:54:00.000Z'),
        permissions: () => [],
        http: { controllers: [CustomerBookingsController] },
        rpc: {
          imports: [
            KafkaModule.forRoot(
              broker.options({
                clientId: 'booking',
                groupId: broker.groupId(),
                startPosition: 'EARLIEST',
              }),
            ),
          ],
          controllers: [EmailSourceController],
          providers: [
            ...mailer.providers.filter(
              (provider) =>
                !('provide' in provider) || provider.provide !== KafkaService,
            ),
            { provide: DepartureNotificationsPublisher, useValue: null },
          ],
        },
      });
      const response = await fetch(base + '/account/bookings?locale=vi', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'customer-a',
        },
        body: JSON.stringify({
          ...fixture.body,
          phoneNumber: '0901234567',
          email: 'booking-contact@example.test',
          infantCount: 0,
          adultCount: 1,
          childCount: 0,
          expectedAdultPriceVnd: 7900000,
        }),
      });
      expect(response.status).toBe(201);
      await waitForKafka(
        async () =>
          Number((await broker.admin.fetchTopicOffsets(sendEmail))[0].high) > 0,
      );
      expect(mailer.attempts).toHaveLength(0);
      await broker.startApp(
        [
          EmailConsumer,
          NotificationService,
          {
            provide: ConfigService,
            useValue: new ConfigService({
              EMAIL_CONFIG: { API_KEY: 'test', FROM: 'sender@example.test' },
            }),
          },
          { provide: InboxDatabase, useValue: { connect: async () => db } },
          { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: fixture.client },
          { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: null },
        ],
        { clientId: 'notification', groupId, startPosition: 'EARLIEST' },
      );
      await waitForKafka(
        async () =>
          Boolean(
            (
              await db.query(
                "SELECT id FROM booking_email_outbox WHERE outcome='sent'",
              )
            ).length,
          ),
        20000,
      );
      expect(mailer.attempts).toHaveLength(2);
      expect(mailer.emails.size).toBe(1);
    } finally {
      await fixture.close();
      await broker.admin.deleteTopics({ topics });
      await broker.close();
      mailer.close();
    }
  }, 60000);
});
