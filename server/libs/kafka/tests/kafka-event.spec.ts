import { Metadata } from '@grpc/grpc-js';
import { Inject, Injectable } from '@nestjs/common';
import { IsString } from 'class-validator';
import { Kafka, logLevel } from 'kafkajs';

import {
  defineKafkaTopic,
  KafkaCommand,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaMessageValidationError,
  KafkaService,
} from '@common/kafka';
import { grpcCallContext, PROCESS_ID_METADATA } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';

import {
  KafkaFixture,
  kafkaTestBrokers,
  PaymentPaidDto,
  waitForKafka,
} from './kafka-fixture';

class PaymentPaidV2Dto extends PaymentPaidDto {
  @IsString()
  currency!: string;
}

describe('Kafka business events', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('rejects invalid topic names and competing DTOs for the same topic', () => {
    const topic = fixture.topic('paid');
    defineKafkaTopic(topic, 'event', PaymentPaidDto);

    expect(() =>
      defineKafkaTopic(topic.toUpperCase(), 'event', PaymentPaidDto),
    ).toThrow('Invalid Kafka event topic name');
    expect(() => defineKafkaTopic(topic, 'event', PaymentPaidV2Dto)).toThrow(
      'already has a different DTO',
    );
  });

  it('accepts the longest topic and largest safe version, including hyphenated names', () => {
    const topic =
      'billing-2.event.payment-received-3.v9007199254740991'.padStart(249, 'a');

    expect(defineKafkaTopic(topic, 'event', PaymentPaidDto)).toBe(topic);
    expect(() =>
      defineKafkaTopic(`a${topic}`, 'event', PaymentPaidDto),
    ).toThrow('Invalid Kafka event topic name');
  });

  it.each([
    '2billing.event.paid.v1',
    'billing-.event.paid.v1',
    'billing.event.2paid.v1',
    'billing.event.payment--received.v1',
    'billing.command.paid.v1',
    'billing.event.paid.v0',
    'billing.event.paid.v01',
    'billing.event.paid.v1e2',
    'billing.event.paid.v9007199254740992',
    'billing.event.paid.v1.extra',
    'billing.event.paid.v1\n',
  ])('rejects malformed event topic %j', (topic) => {
    expect(() => defineKafkaTopic(topic, 'event', PaymentPaidDto)).toThrow(
      'Invalid Kafka event topic name',
    );
  });

  it('rejects unknown kinds and non-string names supplied at runtime', () => {
    expect(() =>
      defineKafkaTopic(
        'billing.other.paid.v1',
        'other' as 'event',
        PaymentPaidDto,
      ),
    ).toThrow('Invalid Kafka other topic name');
    expect(() =>
      defineKafkaTopic(
        ['billing.event.paid.v1'] as unknown as string,
        'event',
        PaymentPaidDto,
      ),
    ).toThrow('Invalid Kafka event topic name');
  });

  it('publishes an event from a business module and receives it with its key', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const received: { payload: unknown; context: KafkaMessageContext }[] = [];

    @Injectable()
    class BookingEvents {
      constructor(@Inject(KafkaService) private readonly kafka: KafkaService) {}

      publishPayment(metadata: Metadata) {
        const options = {
          ...grpcCallContext(metadata),
          key: 'booking-42',
          messageId: 'outbox-45',
          correlationId: 'checkout-42',
          causationId: 'payment-request-42',
        };

        return this.kafka.publish(topic, { amount: 450000 }, options);
      }

      @KafkaEvent(topic)
      onPayment(payload: unknown, context: KafkaMessageContext) {
        received.push({ payload, context });
      }
    }

    await fixture.createTopic(topic);

    const app = await fixture.startApp([BookingEvents]);
    const metadata = new Metadata();
    metadata.set(PROCESS_ID_METADATA, 'http-payment-42');

    await app.get(BookingEvents).publishPayment(metadata);
    await waitForKafka(() => received.length === 1);

    expect(received).toEqual([
      {
        payload: { amount: 450000 },
        context: expect.objectContaining({
          topic,
          partition: 0,
          offset: '0',
          key: 'booking-42',
          metadata: {
            messageId: 'outbox-45',
            type: topic.replace(/\.v1$/, ''),
            version: 1,
            source: fixture.options().clientId,
            timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
            processId: 'http-payment-42',
            correlationId: 'checkout-42',
            causationId: 'payment-request-42',
          },
        }),
      },
    ]);
  });

  it('continues separate process IDs across nested events and commands from concurrent handlers', async () => {
    const paid = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const recorded = defineKafkaTopic(
      fixture.topic('recorded'),
      'event',
      PaymentPaidDto,
    );
    const reconcile = defineKafkaTopic(
      fixture.topic('reconcile', 'command'),
      'command',
      PaymentPaidDto,
      fixture.groupId(),
    );
    const firstProcessId = getProcessId();
    const secondProcessId = getProcessId();
    const overrideProcessId = getProcessId();
    const handlers = new Set<number>();
    let releaseHandlers!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseHandlers = resolve;
    });
    const events = new Map<number, string>();
    const commands = new Map<number, string>();

    @Injectable()
    class PaymentEvents {
      constructor(@Inject(KafkaService) private readonly kafka: KafkaService) {}

      @KafkaEvent(paid)
      async onPaid(payload: PaymentPaidDto, { key }: KafkaMessageContext) {
        handlers.add(payload.amount);
        await gate;

        await this.kafka.publish(recorded, payload, { key });
        await this.kafka.sendCommand(reconcile, payload, {
          key,
          processId: payload.amount === 101 ? overrideProcessId : undefined,
        });
      }

      @KafkaEvent(recorded)
      onRecorded(
        { amount }: PaymentPaidDto,
        { metadata }: KafkaMessageContext,
      ) {
        events.set(amount, metadata.processId);
      }

      @KafkaCommand(reconcile)
      onReconcile(
        { amount }: PaymentPaidDto,
        { metadata }: KafkaMessageContext,
      ) {
        commands.set(amount, metadata.processId);
      }
    }

    await fixture.createTopic(paid, 2);
    await fixture.createTopic(recorded);
    await fixture.createTopic(reconcile);

    const producer = await fixture.startApp([], { mode: 'PRODUCER' });
    const kafka = producer.get(KafkaService);

    await kafka.publish(
      paid,
      { amount: 101 },
      {
        key: 'booking-1',
        processId: firstProcessId,
      },
    );
    await kafka.publish(
      paid,
      { amount: 102 },
      {
        key: 'booking-3',
        processId: secondProcessId,
      },
    );

    const app = await fixture.startApp([PaymentEvents]);

    try {
      await waitForKafka(() => handlers.size === 2);
      await app
        .get(KafkaService)
        .publish(recorded, { amount: 103 }, { key: 'booking-3' });
    } finally {
      releaseHandlers();
    }

    await waitForKafka(() => events.size === 3 && commands.size === 2);

    expect(events.get(101)).toBe(firstProcessId);
    expect(events.get(102)).toBe(secondProcessId);
    expect(events.get(103)).toMatch(
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/,
    );
    expect([firstProcessId, secondProcessId]).not.toContain(events.get(103));
    expect(commands.get(101)).toBe(overrideProcessId);
    expect(commands.get(102)).toBe(secondProcessId);
  });

  it('rejects publishing to an undeclared topic without creating it', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('undeclared'),
      'event',
      PaymentPaidDto,
    );
    const app = await fixture.startApp([], { retry: { retries: 1 } });

    await expect(
      app
        .get(KafkaService)
        .publish(topic, { amount: 450000 }, { key: 'booking-43' }),
    ).rejects.toThrow();

    await fixture.admin.connect();
    expect(await fixture.admin.listTopics()).not.toContain(topic);
  });

  it('rejects an invalid payload before writing to Kafka', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    await fixture.createTopic(topic);
    const app = await fixture.startApp();

    await expect(
      app
        .get(KafkaService)
        .publish(topic, { amount: -1 }, { key: 'booking-42' }),
    ).rejects.toThrow(KafkaMessageValidationError);

    expect(await fixture.admin.fetchTopicOffsets(topic)).toEqual([
      expect.objectContaining({ partition: 0, offset: '0' }),
    ]);
  });

  it('supports additive fields and distinct contracts on two active topic versions', async () => {
    const first = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const second = defineKafkaTopic(
      fixture.topic('paid', 'event', 2),
      'event',
      PaymentPaidV2Dto,
    );
    const received = new Map<number, object>();
    let firstContext: KafkaMessageContext | undefined;

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(first)
      onV1(payload: PaymentPaidDto, context: KafkaMessageContext) {
        firstContext = context;
        received.set(1, payload);
      }

      @KafkaEvent(second)
      onV2(payload: PaymentPaidV2Dto) {
        received.set(2, payload);
      }
    }

    await fixture.createTopic(first);
    await fixture.createTopic(second);

    const app = await fixture.startApp([PaymentEvents]);
    const kafka = app.get(KafkaService);
    const additivePayload = { amount: 450000, settlementId: 'settlement-42' };

    await kafka.publish(first, additivePayload, { key: 'booking-42' });
    await kafka.publish(
      second,
      { amount: 450000, currency: 'VND' },
      { key: 'booking-42' },
    );
    await waitForKafka(() => received.size === 2);

    expect(firstContext?.metadata).toEqual(
      expect.objectContaining({
        version: 1,
        messageId: expect.any(String),
        processId: expect.any(String),
      }),
    );
    expect(received).toEqual(
      new Map([
        [1, { amount: 450000, settlementId: 'settlement-42' }],
        [2, { amount: 450000, currency: 'VND' }],
      ]),
    );
  });

  it.each([
    {
      name: 'invalid JSON',
      value: '{',
    },
    {
      name: 'invalid envelope',
      envelope: { processId: null },
    },
    {
      name: 'invalid payload',
      envelope: { payload: { amount: '450000' } },
    },
    {
      name: 'mismatched version',
      envelope: { version: 2 },
    },
  ])(
    'keeps $name away from the business handler',
    async ({ value, envelope }) => {
      const topic = defineKafkaTopic(
        fixture.topic('paid'),
        'event',
        PaymentPaidDto,
      );
      const groupId = fixture.groupId();
      const deadLetterTopic = `${topic}.${groupId}.dlt`;
      const received: {
        payload: PaymentPaidDto;
        context: KafkaMessageContext;
      }[] = [];
      const deadLetters: string[] = [];

      @Injectable()
      class PaymentEvents {
        @KafkaEvent(topic)
        onPaid(payload: PaymentPaidDto, context: KafkaMessageContext) {
          received.push({ payload, context });
        }
      }

      await fixture.createTopic(topic);
      await fixture.createTopic(deadLetterTopic);
      await fixture.startApp([PaymentEvents]);

      const producer = new Kafka({
        brokers: kafkaTestBrokers,
        logLevel: logLevel.NOTHING,
      }).producer();
      const reader = new Kafka({
        brokers: kafkaTestBrokers,
        logLevel: logLevel.NOTHING,
      }).consumer({ groupId: fixture.groupId('read-dlt') });
      const validEnvelope = {
        messageId: 'payment-42',
        type: topic.replace(/\.v1$/, ''),
        version: 1,
        source: 'payment',
        timestamp: '2026-12-15T01:00:00.000Z',
        processId: 'checkout-42',
        payload: { amount: 450000 },
      };

      try {
        await Promise.all([producer.connect(), reader.connect()]);
        await reader.subscribe({ topic: deadLetterTopic, fromBeginning: true });
        await reader.run({
          eachMessage: async ({ message }) => {
            deadLetters.push(message.value?.toString() ?? '');
          },
        });
        await producer.send({
          topic,
          messages: [
            {
              key: 'booking-42',
              partition: 0,
              value: value ?? JSON.stringify({ ...validEnvelope, ...envelope }),
            },
            {
              key: 'booking-43',
              partition: 0,
              value: JSON.stringify({
                ...validEnvelope,
                messageId: 'payment-43',
                payload: { amount: 500000 },
              }),
            },
          ],
        });
        await waitForKafka(async () => {
          const [committed] = await fixture.admin.fetchOffsets({
            groupId,
            topics: [topic],
          });

          return (
            deadLetters.length > 0 &&
            received.length > 0 &&
            committed.partitions.some(
              ({ partition, offset }) => partition === 0 && offset === '2',
            )
          );
        });

        expect(deadLetters).toHaveLength(1);
        expect(JSON.parse(deadLetters[0])).toEqual(
          expect.objectContaining({
            topic,
            groupId,
            partition: 0,
            offset: '0',
            errorCode: 'INVALID_MESSAGE',
            attempts: 0,
            value: Buffer.from(
              value ?? JSON.stringify({ ...validEnvelope, ...envelope }),
            ).toString('base64'),
          }),
        );
        expect(received).toEqual([
          {
            payload: { amount: 500000 },
            context: expect.objectContaining({
              topic,
              partition: 0,
              offset: '1',
              key: 'booking-43',
            }),
          },
        ]);
      } finally {
        await Promise.all([producer.disconnect(), reader.disconnect()]);
      }
    },
  );
});
