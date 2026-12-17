import { jest } from '@jest/globals';
import { Injectable, Logger } from '@nestjs/common';
import { Kafka, logLevel } from 'kafkajs';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaNonRetryableError,
  KafkaReplayService,
  KafkaRetryableError,
  KafkaService,
} from '@common/kafka';

import {
  KafkaFixture,
  kafkaTestBrokers,
  PaymentPaidDto,
  waitForKafka,
} from './kafka-fixture';
import { ProducerNetwork } from './kafka-producer-network';

describe('Kafka dead letters', () => {
  let fixture: KafkaFixture;
  const testKafka = new Kafka({
    brokers: kafkaTestBrokers,
    logLevel: logLevel.NOTHING,
  });

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('retains the original message after retries and advances the source partition after writing the group DLT', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId('failed');
    const deadLetterTopic = `${topic}.${groupId}.dlt`;
    const observed: { amount: number; messageId: string }[] = [];
    const deadLetters: { key: Buffer | null; value: string | undefined }[] = [];

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic, {
        groupId,
        retry: { maxAttempts: 2, initialDelayMs: 10, jitter: 0 },
      })
      onPaid({ amount }: PaymentPaidDto, { metadata }: KafkaMessageContext) {
        observed.push({ amount, messageId: metadata.messageId });

        if (amount === 101) {
          throw new KafkaRetryableError('Temporary payment failure');
        }
      }
    }

    await fixture.createTopic(topic);
    await fixture.createTopic(deadLetterTopic);

    const reader = testKafka.consumer({
      groupId: fixture.groupId('read-dlt'),
      allowAutoTopicCreation: false,
    });
    const rawProducer = testKafka.producer();
    const warn = jest.spyOn(Logger.prototype, 'warn');
    const error = jest.spyOn(Logger.prototype, 'error');

    await reader.connect();

    try {
      await reader.subscribe({ topic: deadLetterTopic, fromBeginning: true });
      await reader.run({
        eachMessage: async ({ message }) => {
          deadLetters.push({
            key: message.key,
            value: message.value?.toString(),
          });
        },
      });

      const consumer = await fixture.startApp([PaymentEvents], {
        mode: 'CONSUMER',
      });
      const producer = await fixture.startApp([], { mode: 'PRODUCER' });
      await expect(
        consumer
          .get(KafkaService)
          .publish(topic, { amount: 100 }, { key: 'booking-42' }),
      ).rejects.toThrow('Kafka producer is disabled');

      const envelope = {
        messageId: 'payment-101',
        processId: 'checkout-42',
        payload: { amount: 101 },
        source: fixture.options().clientId,
        timestamp: new Date().toISOString(),
        type: topic.replace(/\.v1$/, ''),
        version: 1,
        token: 'fake-envelope-token',
      };
      await rawProducer.connect();
      await rawProducer.send({
        topic,
        messages: [{ key: 'booking-42', value: JSON.stringify(envelope) }],
      });
      await producer.get(KafkaService).publish(
        topic,
        { amount: 102 },
        {
          key: 'booking-42',
          messageId: 'payment-102',
        },
      );

      await waitForKafka(() => deadLetters.length > 0 && observed.length >= 3);
      expect(observed).toEqual([
        { amount: 101, messageId: 'payment-101' },
        { amount: 101, messageId: 'payment-101' },
        { amount: 102, messageId: 'payment-102' },
      ]);
      expect(deadLetters).toHaveLength(1);
      expect(deadLetters[0].key).toEqual(Buffer.from('booking-42'));

      const deadLetter = JSON.parse(deadLetters[0].value ?? 'null');

      expect(deadLetter).toEqual({
        topic,
        groupId,
        partition: 0,
        offset: '0',
        key: Buffer.from('booking-42').toString('base64'),
        value: expect.any(String),
        messageId: 'payment-101',
        processId: 'checkout-42',
        attempts: 2,
        errorCode: 'RETRIES_EXHAUSTED',
        failedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      });
      expect(
        JSON.parse(Buffer.from(deadLetter.value, 'base64').toString()),
      ).toEqual(envelope);
      expect(
        JSON.stringify([...warn.mock.calls, ...error.mock.calls]),
      ).not.toContain('fake-envelope-token');
    } finally {
      warn.mockRestore();
      error.mockRestore();
      await Promise.all([reader.disconnect(), rawProducer.disconnect()]);
    }
  });

  it('retains malformed original bytes and available message IDs without invoking the handler', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId();
    const deadLetterTopic = `${topic}.${groupId}.dlt`;
    const replayTopic = `${topic}.${groupId}.replay`;
    const invalidValue = Buffer.from([0xc3, 0x28]);
    const invalidKey = Buffer.from([0x80]);
    const invalidEnvelope = Buffer.from(
      '{ "messageId": "payment-42", "processId": "fake-unvalidated-customer-email@example.com", "payload": false }',
    );
    const deadLetters: { key: Buffer | null; value: string }[] = [];
    const handle = jest.fn();

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic)
      onPaid(payload: PaymentPaidDto) {
        handle(payload);
      }
    }

    await fixture.createTopic(topic);
    await fixture.createTopic(deadLetterTopic);
    await fixture.createTopic(replayTopic);
    await fixture.startApp([PaymentEvents], { mode: 'CONSUMER' });
    const operator = await fixture.startApp([], { mode: 'PRODUCER' });

    const producer = testKafka.producer();
    const reader = testKafka.consumer({ groupId: fixture.groupId('read-dlt') });
    const info = jest.spyOn(Logger.prototype, 'log');
    const error = jest.spyOn(Logger.prototype, 'error');

    try {
      await Promise.all([reader.connect(), producer.connect()]);
      await reader.subscribe({
        topics: [deadLetterTopic],
        fromBeginning: true,
      });
      await reader.run({
        eachMessage: async ({ message }) => {
          deadLetters.push({
            key: message.key,
            value: message.value?.toString() ?? '',
          });
        },
      });
      await producer.send({
        topic,
        messages: [
          { key: invalidKey, value: invalidValue },
          { key: null, value: invalidEnvelope },
        ],
      });

      await waitForKafka(() => deadLetters.length >= 2);
      expect(handle).not.toHaveBeenCalled();
      expect(deadLetters.map(({ key }) => key)).toEqual([invalidKey, null]);
      expect(deadLetters.map(({ value }) => JSON.parse(value))).toEqual([
        expect.objectContaining({
          key: invalidKey.toString('base64'),
          value: invalidValue.toString('base64'),
          offset: '0',
          attempts: 0,
          errorCode: 'INVALID_MESSAGE',
        }),
        expect.objectContaining({
          key: null,
          value: invalidEnvelope.toString('base64'),
          offset: '1',
          messageId: 'payment-42',
          attempts: 0,
          errorCode: 'INVALID_MESSAGE',
        }),
      ]);
      await expect(
        operator
          .get(KafkaReplayService)
          .replay({ topic: deadLetterTopic, partition: 0, offset: '1' }),
      ).resolves.toMatchObject({
        outcome: 'published',
        destination: { topic: replayTopic },
        processId: 'fake-unvalidated-customer-email@example.com',
      });
      expect(info).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'replay', status: 'published' }),
      );
      expect(
        JSON.stringify([...info.mock.calls, ...error.mock.calls]),
      ).not.toContain('fake-unvalidated-customer-email@example.com');
    } finally {
      info.mockRestore();
      error.mockRestore();
      await Promise.all([producer.disconnect(), reader.disconnect()]);
    }
  });

  it.each(['missing topic', 'lost acknowledgement'])(
    'retains the source offset and warns on DLT failure (%s)',
    async (failure) => {
      const topic = defineKafkaTopic(
        fixture.topic('paid'),
        'event',
        PaymentPaidDto,
      );
      const groupId = fixture.groupId();
      const deadLetterTopic = `${topic}.${groupId}.dlt`;
      const network = new ProducerNetwork();
      const messageId = 'payment-101';
      const observed: number[] = [];
      let failing = true;

      @Injectable()
      class PaymentEvents {
        @KafkaEvent(topic)
        onPaid({ amount }: PaymentPaidDto) {
          observed.push(amount);

          if (amount === 101 && failing) {
            throw new KafkaNonRetryableError('Payment could not be completed');
          }
        }
      }

      await fixture.createTopic(topic);

      if (failure === 'lost acknowledgement') {
        await fixture.createTopic(deadLetterTopic);
        network.dropAcknowledgementFor = messageId;
      }

      const warning = jest.spyOn(Logger.prototype, 'warn');

      try {
        const consumer = await fixture.startApp([PaymentEvents], {
          mode: 'CONSUMER',
          socketFactory: network.socketFactory,
          retry: { retries: 0 },
        });
        const producer = await fixture.startApp([], { mode: 'PRODUCER' });
        const kafka = producer.get(KafkaService);

        await kafka.publish(
          topic,
          { amount: 101 },
          { key: 'booking-42', messageId },
        );
        await kafka.publish(topic, { amount: 102 }, { key: 'booking-42' });

        await waitForKafka(() => warning.mock.calls.length > 0);

        expect(warning).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Kafka dead letter write failed. Source offset retained',
            deadLetterTopic,
            offset: '0',
            errorCode: 'NON_RETRYABLE_ERROR',
          }),
        );
        expect(observed).toEqual([101]);

        if (failure === 'lost acknowledgement') {
          expect(
            await fixture.admin.fetchTopicOffsets(deadLetterTopic),
          ).toEqual([expect.objectContaining({ high: '1' })]);
        } else {
          expect(await fixture.admin.listTopics()).not.toContain(
            deadLetterTopic,
          );
        }

        const [committed] = await fixture.admin.fetchOffsets({
          groupId,
          topics: [topic],
        });

        expect(committed.partitions).toContainEqual(
          expect.objectContaining({ partition: 0, offset: '-1' }),
        );

        await fixture.closeApp(consumer);
        failing = false;

        await fixture.startApp([PaymentEvents], { mode: 'CONSUMER' });
        await waitForKafka(() => observed.length >= 3);

        expect(observed).toEqual([101, 101, 102]);
      } finally {
        warning.mockRestore();
      }
    },
  );
});
