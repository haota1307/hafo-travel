import { createConnection, Socket } from 'node:net';

import { jest } from '@jest/globals';
import { Injectable, Logger } from '@nestjs/common';
import type { KafkaConfig } from 'kafkajs';

import {
  defineKafkaTopic,
  KafkaEvent,
  KafkaHealthService,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

class BrokerConnection {
  private readonly sockets = new Set<Socket>();

  online = true;

  readonly socketFactory: NonNullable<KafkaConfig['socketFactory']> = ({
    host,
    port,
    onConnect,
  }) => {
    const socket = this.online
      ? createConnection({ host, port }, onConnect)
      : new Socket();

    if (!this.online) {
      queueMicrotask(() => {
        socket.destroy(
          Object.assign(new Error('Connection refused: fake-broker-password'), {
            code: 'ECONNREFUSED',
          }),
        );
      });
    }

    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));

    return socket;
  };

  interrupt(): void {
    this.online = false;

    for (const socket of this.sockets) {
      socket.destroy(
        Object.assign(new Error('Connection reset: fake-broker-password'), {
          code: 'ECONNRESET',
        }),
      );
    }
  }
}

describe('Kafka health and recovery', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await fixture.close();
  });

  it('keeps an optional app running through broker outage and resumes delivery', async () => {
    const network = new BrokerConnection();
    const topic = defineKafkaTopic(
      fixture.topic('recovery'),
      'event',
      PaymentPaidDto,
    );
    const received: number[] = [];
    await fixture.createTopic(topic);
    const info = jest.spyOn(Logger.prototype, 'log');
    const error = jest.spyOn(Logger.prototype, 'error');

    @Injectable()
    class BusinessService {
      ping(): string {
        return 'ok';
      }

      @KafkaEvent(topic)
      handle({ amount }: PaymentPaidDto): void {
        received.push(amount);
      }
    }

    const app = await fixture.startApp([BusinessService], {
      socketFactory: network.socketFactory,
      connectionTimeout: 250,
      retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
    });
    const health = app.get(KafkaHealthService);
    const kafka = app.get(KafkaService);
    const publish = (amount: number) =>
      kafka.publish(topic, { amount }, { key: 'order-1' });

    expect(health.check()).toMatchObject({
      status: 'healthy',
      producer: 'healthy',
      consumer: 'healthy',
      ready: true,
    });
    await publish(1);
    await waitForKafka(() => received.includes(1));

    network.interrupt();
    await waitForKafka(() => health.check().status === 'unhealthy');
    await expect(publish(2)).rejects.toMatchObject({ kind: 'unavailable' });
    expect(app.get(BusinessService).ping()).toBe('ok');
    expect(health.check()).toMatchObject({
      status: 'unhealthy',
      producer: 'unhealthy',
      consumer: 'unhealthy',
      ready: true,
      failures: ['unavailable'],
    });

    network.online = true;
    await waitForKafka(() => health.check().status === 'healthy', 45000);
    await publish(3);
    await waitForKafka(() => received.includes(3));

    for (const context of [
      { role: 'producer' },
      { role: 'consumer', groupId: fixture.groupId() },
    ]) {
      expect(info).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'connection',
          status: 'connected',
          ...context,
        }),
      );
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'connection',
          status: 'disconnected',
          errorCode: 'unavailable',
          ...context,
        }),
      );
      expect(info).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'connection',
          status: 'reconnected',
          ...context,
        }),
      );
    }

    expect(
      JSON.stringify([...info.mock.calls, ...error.mock.calls]),
    ).not.toContain('fake-broker-password');
  }, 60000);

  it('reports a missing topic and begins consuming after it is created', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('missing'),
      'event',
      PaymentPaidDto,
    );
    const received: number[] = [];

    @Injectable()
    class Handler {
      @KafkaEvent(topic)
      handle({ amount }: PaymentPaidDto): void {
        received.push(amount);
      }
    }

    const app = await fixture.startApp([Handler], {
      retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
    });
    const health = app.get(KafkaHealthService);
    const kafka = app.get(KafkaService);

    expect(health.check()).toEqual({
      status: 'degraded',
      producer: 'healthy',
      consumer: 'unhealthy',
      ready: true,
      failures: ['missing-topic'],
    });
    await expect(
      kafka.publish(topic, { amount: 1 }, { key: 'order-1' }),
    ).rejects.toMatchObject({ kind: 'missing-topic' });
    await fixture.admin.connect();
    expect(await fixture.admin.listTopics()).not.toContain(topic);

    await fixture.createTopic(topic);
    await waitForKafka(() => health.check().status === 'healthy');
    await kafka.publish(topic, { amount: 2 }, { key: 'order-1' });
    await waitForKafka(() => received.includes(2));
  });

  it('rejects starting with an unavailable required broker', async () => {
    const network = new BrokerConnection();
    network.interrupt();

    await expect(
      fixture.startApp([], {
        required: true,
        mode: 'PRODUCER',
        socketFactory: network.socketFactory,
        connectionTimeout: 250,
        retry: { retries: 0 },
      }),
    ).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('reports readiness for an enabled producer even with consumer disabled', async () => {
    const network = new BrokerConnection();
    const app = await fixture.startApp([], {
      required: true,
      mode: 'PRODUCER',
      socketFactory: network.socketFactory,
      connectionTimeout: 250,
      retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
    });
    const health = app.get(KafkaHealthService);

    expect(health.check()).toEqual({
      status: 'healthy',
      producer: 'healthy',
      consumer: 'disabled',
      ready: true,
      failures: [],
    });

    network.interrupt();
    await waitForKafka(() => !health.check().ready);

    expect(health.check()).toEqual({
      status: 'unhealthy',
      producer: 'unhealthy',
      consumer: 'disabled',
      ready: false,
      failures: ['unavailable'],
    });
  });

  it('reports disabled while Kafka is switched off', async () => {
    const app = await fixture.startApp([], { enabled: false, brokers: [] });

    expect(app.get(KafkaHealthService).check()).toEqual({
      status: 'disabled',
      producer: 'disabled',
      consumer: 'disabled',
      ready: true,
      failures: [],
    });
  });
});
