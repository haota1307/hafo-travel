import { RedisProvider } from '@common/configuration/redis.config';
import type { Redis } from 'ioredis';
import { of } from 'rxjs';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

import type { INestMicroservice } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test, type TestingModule } from '@nestjs/testing';
import { Kafka, logLevel } from 'kafkajs';
import { DataSource } from 'typeorm';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type { ListNotificationsResponse } from '@common/interfaces/grpc/notification/v1/notification';
import { KafkaModule, KafkaReplayService } from '@common/kafka';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { NotificationOutboxRepository } from '@common/notification-delivery/postgres';
import { NotificationOutboxPublisher } from '@common/notification-delivery/postgres.module';
import { createInAppNotification } from '@common/notification-delivery/topic';
import { NotificationsController } from '@bff/notification/controllers/notifications.controller';
import { freePort } from '@bff/test/fixtures/network.fixture';
import { InboxModule } from '@notification/inbox.module';
import { InboxDatabase } from '@notification/repositories/inbox-database';
import { NotificationClock } from '@notification/services/notification-retention';

const url = process.env['BOOKING_TEST_DATABASE_URL'] ?? '';
const brokers =
  process.env['NOTIFICATION_TEST_KAFKA_BROKERS']?.split(',') ?? [];
export const describeNotifications =
  url && brokers.length ? describe : describe.skip;

export function notificationFixture(
  identityClient: object = {
    getService: () => ({ listStaffPermissions: () => of({ items: [] }) }),
  },
  retention?: { now: () => Date; days?: number },
) {
  const database = 'notification_test_' + randomUUID().replaceAll('-', '');
  const admin = new DataSource({ type: 'postgres', url });
  const kafka = new Kafka({ brokers, logLevel: logLevel.NOTHING }).admin();
  let rpc: GrpcOptions;
  let client: ClientGrpcProxy;
  let server: INestMicroservice;
  let producer: TestingModule;

  async function initialize() {
    await admin.initialize();
    await admin.query(`CREATE DATABASE "${database}"`);
    const connection = new URL(url);
    connection.pathname = '/' + database;
    const db = new DataSource({
      type: 'postgres',
      url: connection.href,
      migrations: [
        require('@notification/migrations/1798416000000-notifications.cjs')
          .Notifications1798416000000,
        require('@notification/migrations/1798416000007-notification-work.cjs')
          .NotificationWork1798416000007,
        require('@notification/migrations/1798416000008-notification-preferences.cjs')
          .NotificationPreferences1798416000008,
      ],
    });
    await db.initialize();

    try {
      await db.runMigrations();
    } finally {
      await db.destroy();
    }

    await kafka.connect();
    await kafka.createTopics({
      topics: [
        createInAppNotification,
        `${createInAppNotification}.notification.dlt`,
        `${createInAppNotification}.notification.replay`,
      ].map((topic) => ({ topic, numPartitions: 1, replicationFactor: 1 })),
    });
    rpc = grpcOptions(GRPC_SERVICES.NOTIFICATION_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    client = new ClientGrpcProxy(rpc.options);

    return {
      controllers: [NotificationsController],
      providers: [
        { provide: GRPC_SERVICES.NOTIFICATION_SERVICE, useValue: client },
      ],
    };
  }

  async function publishFrom(dataSource: DataSource, clientId = 'booking') {
    producer = await Test.createTestingModule({
      imports: [KafkaModule.forRoot({ clientId, brokers, mode: 'PRODUCER' })],
      providers: [
        NotificationOutboxRepository,
        NotificationOutboxPublisher,
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    await producer.init();
  }

  async function serveDuringOutage(submit?: () => Promise<void>, count = 1) {
    const topic = `${createInAppNotification}.notification.dlt`;
    const offsets = new Map(
      (await kafka.fetchTopicOffsets(topic)).map(({ partition, high }) => [
        partition,
        BigInt(high),
      ]),
    );
    const records: { partition: number; offset: string }[] = [];
    await admin.query(
      `ALTER DATABASE "${database}" WITH ALLOW_CONNECTIONS false`,
    );

    try {
      if (submit) {
        await admin.query(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1',
          [database],
        );
        await submit();
      } else {
        await serve();
      }

      await waitForKafka(async () => {
        for (const { partition, high } of await kafka.fetchTopicOffsets(
          topic,
        )) {
          let offset = offsets.get(partition) ?? 0n;

          while (offset < BigInt(high) && records.length < count) {
            records.push({ partition, offset: String(offset) });
            offset++;
          }

          offsets.set(partition, offset);
        }

        return records.length === count;
      }, 35000);
    } finally {
      await admin.query(
        `ALTER DATABASE "${database}" WITH ALLOW_CONNECTIONS true`,
      );
    }

    return async () => {
      for (const record of records) {
        const { destination } = await producer.get(KafkaReplayService).replay({
          topic,
          ...record,
        });
        await waitForKafka(async () => {
          const [result] = await kafka.fetchOffsets({
            groupId: 'notification',
            topics: [destination.topic],
          });

          const committed = result.partitions.find(
            ({ partition }) => partition === destination.partition,
          );

          return (
            committed !== undefined &&
            destination.offset !== undefined &&
            BigInt(committed.offset) > BigInt(destination.offset)
          );
        });
      }
    };
  }

  async function temporaryOutage(submit: () => Promise<void>) {
    const [{ high: offset }] = await kafka.fetchTopicOffsets(
      createInAppNotification,
    );
    await admin.query(
      `ALTER DATABASE "${database}" WITH ALLOW_CONNECTIONS false`,
    );

    try {
      await admin.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1',
        [database],
      );
      await submit();
      await waitForKafka(async () => {
        const [{ high }] = await kafka.fetchTopicOffsets(
          createInAppNotification,
        );

        return BigInt(high) > BigInt(offset);
      });
      await delay(500);
    } finally {
      await admin.query(
        `ALTER DATABASE "${database}" WITH ALLOW_CONNECTIONS true`,
      );
    }
  }

  async function serve(booking?: ClientGrpcProxy, publisher?: Redis) {
    const connection = new URL(url);
    const redis = new URL(
      process.env['BOOKING_TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6379',
    );
    const builder = Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NOTIFICATION_RETENTION_DAYS: retention?.days ?? 180,
              REDIS_CONFIG: {
                HOST: redis.hostname,
                PORT: Number(redis.port || 6379),
              },
              TYPEORM_CONFIG: {
                HOST: connection.hostname,
                PORT: Number(connection.port || 5432),
                DATABASE: database,
                USERNAME: decodeURIComponent(connection.username),
                PASSWORD: decodeURIComponent(connection.password),
              },
            }),
          ],
        }),
        KafkaModule.forRoot({
          clientId: 'notification',
          brokers,
          groupId: 'notification',
          mode: 'CONSUMER',
          startPosition: 'EARLIEST',
          consumeReplay: true,
        }),
        InboxModule,
      ],
    })
      .overrideProvider(NotificationClock)
      .useValue(
        retention
          ? { now: retention.now, interval: 500 }
          : new NotificationClock(),
      )
      .overrideProvider(GRPC_SERVICES.BOOKING_SERVICE)
      .useValue(
        booking ?? {
          getService: () => ({ getReconciliationAssignee: () => of({}) }),
        },
      )
      .overrideProvider(GRPC_SERVICES.IDENTITY_SERVICE)
      .useValue(identityClient);

    if (publisher) {
      builder
        .overrideProvider(RedisProvider)
        .useValue({ createClient: () => publisher });
    }

    const app = await builder.compile();
    server = app.createNestMicroservice<GrpcOptions>({ ...rpc, logger: false });
    server.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await server.listen();
  }

  async function list(
    base: string,
    userId: string,
    filters: Record<string, string> = {},
  ): Promise<ListNotificationsResponse> {
    const response = await fetch(
      `${base}/notifications?${new URLSearchParams(filters)}`,
      {
        headers: { 'x-test-actor': userId },
      },
    );
    expect(response.status).toBe(200);

    return response.json() as Promise<ListNotificationsResponse>;
  }

  async function waitForCount(base: string, userId: string, count: number) {
    await waitForKafka(
      async () => (await list(base, userId)).unreadCount === count,
      15000,
    );

    return list(base, userId);
  }

  function markRead(base: string, userId: string, id: string) {
    return fetch(`${base}/notifications/${id}/read`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': userId },
      body: JSON.stringify({ read: true }),
    });
  }

  async function close() {
    await producer?.close();
    await server?.close();
    client?.close();
    await kafka.disconnect();

    if (admin.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
      await admin.destroy();
    }
  }

  return {
    connect: () => server.get(InboxDatabase).connect(),
    initialize,
    publishFrom,
    serve,
    serveDuringOutage,
    temporaryOutage,
    list,
    waitForCount,
    markRead,
    close,
  };
}
