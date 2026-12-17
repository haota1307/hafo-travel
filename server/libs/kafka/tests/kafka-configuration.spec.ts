import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaModule,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka module configuration', () => {
  const fixture = new KafkaFixture();

  afterAll(async () => {
    await fixture.close();
  });

  it('injects async configuration and exchanges an event between consumer and producer modes', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('modes'),
      'event',
      PaymentPaidDto,
    );
    const received: { payload: PaymentPaidDto; key: string }[] = [];

    await fixture.createTopic(topic);

    @Injectable()
    class Handler {
      @KafkaEvent(topic)
      handle(payload: PaymentPaidDto, { key }: KafkaMessageContext) {
        received.push({ payload, key });
      }
    }

    @Module({ providers: [Handler] })
    class BusinessModule {}

    @Module({
      providers: [
        { provide: 'CONFIG', useValue: fixture.options({ mode: 'CONSUMER' }) },
      ],
      exports: ['CONFIG'],
    })
    class ConfigurationModule {}

    const consumer = await Test.createTestingModule({
      imports: [
        KafkaModule.forRootAsync({
          imports: [ConfigurationModule],
          inject: ['CONFIG'],
          useFactory: (options) => options,
        }),
        BusinessModule,
      ],
    }).compile();

    await consumer.init();

    try {
      const producer = await fixture.startApp([], {
        mode: 'PRODUCER',
        groupId: undefined,
      });

      await producer
        .get(KafkaService)
        .publish(topic, { amount: 1 }, { key: 'order-1' });
      await waitForKafka(() => received.length === 1);

      expect(received).toEqual([{ payload: { amount: 1 }, key: 'order-1' }]);
      expect(await fixture.admin.listTopics()).not.toContain(`${topic}.reply`);
    } finally {
      await consumer.close();
    }
  });

  it('starts without a broker when disabled', async () => {
    const app = await fixture.startApp([], { enabled: false, brokers: [] });

    expect(app.get(KafkaService)).toBeDefined();
  });

  it.each([
    [{ brokers: ['bad broker'], groupId: 'group' }, 'brokers'],
    [{ brokers: ['localhost:9092'], groupId: undefined }, 'groupId'],
  ])('rejects invalid configuration', async (options, field) => {
    await expect(
      Test.createTestingModule({
        imports: [KafkaModule.forRoot({ clientId: 'test', ...options })],
      }).compile(),
    ).rejects.toThrow(field);
  });
});
