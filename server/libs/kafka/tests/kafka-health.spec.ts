import { randomUUID } from 'node:crypto';

import { jest } from '@jest/globals';
import { Injectable, Logger } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  KafkaHealthService,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';
import { ProducerNetwork } from './kafka-producer-network';

@Injectable()
class BusinessService {
  ping(): string {
    return 'ok';
  }
}

function createPaymentHandler(topicName: string) {
  const topic = defineKafkaTopic(topicName, 'event', PaymentPaidDto);
  const received: number[] = [];

  @Injectable()
  class Handler {
    @KafkaEvent(topic)
    handle({ amount }: PaymentPaidDto): void {
      received.push(amount);
    }
  }

  return { topic, received, Handler };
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

  it('starts optional services offline and resumes each enabled role without a new send', async () => {
    const network = new ProducerNetwork();
    const { topic, received, Handler } = createPaymentHandler(
      fixture.topic('startup'),
    );

    await fixture.createTopic(topic);
    network.interrupt();

    const producer = await fixture.startApp([BusinessService], {
      ...network.options,
      mode: 'PRODUCER',
    });
    const consumer = await fixture.startApp([Handler], {
      ...network.options,
      mode: 'CONSUMER',
    });
    const sender = producer.get(KafkaHealthService);
    const receiver = consumer.get(KafkaHealthService);
    const kafka = producer.get(KafkaService);
    const publish = () =>
      kafka.publish(topic, { amount: 12 }, { key: 'order-1' });

    expect(producer.get(BusinessService).ping()).toBe('ok');
    expect(sender.check()).toEqual({
      status: 'unhealthy',
      producer: 'unhealthy',
      consumer: 'disabled',
      ready: true,
      failures: ['unavailable'],
    });
    expect(receiver.check()).toEqual({
      status: 'unhealthy',
      producer: 'disabled',
      consumer: 'unhealthy',
      ready: true,
      failures: ['unavailable'],
    });
    await expect(publish()).rejects.toMatchObject({ kind: 'unavailable' });

    network.online = true;
    await waitForKafka(
      () =>
        sender.check().status === 'healthy' &&
        receiver.check().status === 'healthy',
    );

    expect(receiver.check()).toEqual({
      status: 'healthy',
      producer: 'disabled',
      consumer: 'healthy',
      ready: true,
      failures: [],
    });

    await publish();
    await waitForKafka(() => received.length > 0);

    expect(received).toEqual([12]);
  });

  it('keeps an optional app running through broker outage and resumes delivery', async () => {
    const network = new ProducerNetwork();
    const { topic, received, Handler } = createPaymentHandler(
      fixture.topic('recovery'),
    );

    await fixture.createTopic(topic);

    const info = jest.spyOn(Logger.prototype, 'log');
    const error = jest.spyOn(Logger.prototype, 'error');

    const app = await fixture.startApp([BusinessService, Handler], {
      ...network.options,
      mode: 'BOTH',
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

    const messageId = randomUUID();
    const processId = randomUUID();
    const payload = { amount: 2, token: 'private-token' };

    await expect(
      kafka.publish(topic, payload, {
        key: 'customer@example.com',
        messageId,
        processId,
      }),
    ).rejects.toMatchObject({ kind: 'unavailable' });

    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'send',
        status: 'failed',
        topic,
        messageId,
        processId,
      }),
    );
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
    ).not.toMatch(
      /fake-broker-password|private-token|customer@example\.com|payload/,
    );
  }, 60000);

  it('redelivers unfinished work before later updates after losing the consumer connection', async () => {
    const network = new ProducerNetwork();
    const topic = defineKafkaTopic(
      fixture.topic('interrupted'),
      'event',
      PaymentPaidDto,
    );
    const received: number[] = [];
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });

    @Injectable()
    class Handler {
      @KafkaEvent(topic)
      async handle({ amount }: PaymentPaidDto) {
        received.push(amount);

        if (received.length === 1) {
          await blocked;
        }
      }
    }

    await fixture.createTopic(topic);
    const sender = await fixture.startApp([], { mode: 'PRODUCER' });
    const consumer = await fixture.startApp([Handler], {
      ...network.options,
      mode: 'CONSUMER',
    });
    const health = consumer.get(KafkaHealthService);
    const kafka = sender.get(KafkaService);

    try {
      await kafka.publish(topic, { amount: 1 }, { key: 'order' });
      await waitForKafka(() => received.length === 1);
      network.interrupt();
      await kafka.publish(topic, { amount: 2 }, { key: 'order' });
      release();
      await waitForKafka(() => health.check().consumer === 'unhealthy');

      expect(received).toEqual([1]);

      network.online = true;
      await waitForKafka(() => received.includes(2), 45000);

      expect(received).toEqual([1, 1, 2]);
    } finally {
      release();
    }
  }, 60000);

  it('reports a missing topic and begins consuming after it is created', async () => {
    const { topic, received, Handler } = createPaymentHandler(
      fixture.topic('missing'),
    );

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
    const network = new ProducerNetwork();

    network.interrupt();

    await expect(
      fixture.startApp([], {
        ...network.options,
        required: true,
        mode: 'PRODUCER',
      }),
    ).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it.each(['reset', 'refused'])(
    'keeps a required producer unready across retries when connections are %s',
    async (failure) => {
      const network = new ProducerNetwork();
      const info = jest.spyOn(Logger.prototype, 'log');

      const app = await fixture.startApp([], {
        ...network.options,
        required: true,
        mode: 'PRODUCER',
      });
      const health = app.get(KafkaHealthService);

      expect(health.check()).toEqual({
        status: 'healthy',
        producer: 'healthy',
        consumer: 'disabled',
        ready: true,
        failures: [],
      });

      if (failure === 'reset') {
        network.interrupt();
      } else {
        network.online = false;
      }

      await waitForKafka(() => !health.check().ready);

      const attempts = network.attempts;

      await waitForKafka(() => network.attempts > attempts);

      expect(info).not.toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'connection',
          role: 'producer',
          status: 'reconnected',
        }),
      );
      expect(health.check()).toEqual({
        status: 'unhealthy',
        producer: 'unhealthy',
        consumer: 'disabled',
        ready: false,
        failures: ['unavailable'],
      });

      network.online = true;
      await waitForKafka(() => health.check().ready);
    },
  );

  it('keeps a required producer unready after losing an ACK while the idle probe socket stays open', async () => {
    const network = new ProducerNetwork();
    const { topic } = createPaymentHandler(fixture.topic('ack'));

    await fixture.createTopic(topic);

    const app = await fixture.startApp([], {
      mode: 'PRODUCER',
      required: true,
      socketFactory: network.socketFactory,
      retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
    });
    const health = app.get(KafkaHealthService);
    const initialAttempts = network.attempts;
    const info = jest.spyOn(Logger.prototype, 'log');

    await waitForKafka(() => network.attempts > initialAttempts);

    network.dropAcknowledgementFor = 'payment-42';

    await expect(
      app
        .get(KafkaService)
        .publish(topic, { amount: 1 }, { key: 'payment-42' }),
    ).rejects.toMatchObject({ kind: 'unavailable' });

    const attempts = network.attempts;

    await waitForKafka(
      () => health.check().ready || network.attempts > attempts,
    );

    expect(health.check().ready).toBe(false);
    expect(info).not.toHaveBeenCalledWith(
      expect.objectContaining({ role: 'producer', status: 'reconnected' }),
    );

    network.online = true;

    await waitForKafka(() => health.check().ready);
    await app
      .get(KafkaService)
      .publish(topic, { amount: 2 }, { key: 'payment-42' });
  });

  it('reports disabled while Kafka is switched off', async () => {
    const network = new ProducerNetwork();

    const app = await fixture.startApp([], {
      enabled: false,
      brokers: [],
      socketFactory: network.socketFactory,
    });

    expect(network.attempts).toBe(0);
    expect(app.get(KafkaHealthService).check()).toEqual({
      status: 'disabled',
      producer: 'disabled',
      consumer: 'disabled',
      ready: true,
      failures: [],
    });
  });
});
