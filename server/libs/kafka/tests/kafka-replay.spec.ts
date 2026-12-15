import { jest } from '@jest/globals';
import { Injectable, Logger } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaNonRetryableError,
  KafkaReplayService,
  KafkaRetryableError,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka dead letter replay', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('replays the exact dead letter only to the failed group and preserves message identity', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const failedGroup = fixture.groupId('failed');
    const completedGroup = fixture.groupId('completed');
    const deadLetterTopic = `${topic}.${failedGroup}.dlt`;
    const replayTopic = `${topic}.${failedGroup}.replay`;
    const key = 'booking-3';
    const messageId = 'fake-opaque-secret-MJyKZGmNszZA42v3';
    const processId = 'fake-customer@example.com';
    const loggedIdentity = {
      messageId:
        'sha256:2507708ee98555a65ed2e2c9923d4c88e7411cfef2f15919c2d97afc9cebda38',
      processId:
        'sha256:54a999bd5d25679a58df722a7adda0ba4c521fa65bafbe8d57f52f97c04dae36',
    };
    const completed: {
      amount: number;
      metadata: KafkaMessageContext['metadata'];
    }[] = [];
    const recovered: { amount: number; context: KafkaMessageContext }[] = [];
    let failing = true;

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic, {
        groupId: failedGroup,
        retry: { maxAttempts: 2, initialDelayMs: 10 },
      })
      onFailed({ amount }: PaymentPaidDto, context: KafkaMessageContext) {
        if (failing) {
          throw new KafkaRetryableError('raw-error-with-fake-token');
        }

        recovered.push({ amount, context });
      }

      @KafkaEvent(topic, { groupId: completedGroup })
      onCompleted(
        { amount }: PaymentPaidDto,
        { metadata }: KafkaMessageContext,
      ) {
        completed.push({ amount, metadata });
      }
    }

    await fixture.createTopic(topic);
    await fixture.createTopic(deadLetterTopic, 2);
    await fixture.createTopic(replayTopic);
    await fixture.createTopic(`${topic}.${completedGroup}.replay`);

    const debug = jest.spyOn(Logger.prototype, 'debug');
    const info = jest.spyOn(Logger.prototype, 'log');
    const warn = jest.spyOn(Logger.prototype, 'warn');
    const error = jest.spyOn(Logger.prototype, 'error');
    const consumers = await fixture.startApp([PaymentEvents], {
      consumeReplay: true,
      mode: 'CONSUMER',
    });
    const operator = await fixture.startApp([], { mode: 'PRODUCER' });
    const producer = operator.get(KafkaService);

    await producer.publish(topic, { amount: 100 }, { key });
    await producer.publish(
      topic,
      Object.assign(new PaymentPaidDto(), {
        amount: 101,
        customer: 'fake-customer-profile',
        token: 'fake-bearer-token',
        password: 'fake-customer-password',
      }),
      {
        key,
        messageId,
        processId,
      },
    );

    await waitForKafka(async () => {
      const partitions = await fixture.admin.fetchTopicOffsets(deadLetterTopic);

      return (
        partitions.find(({ partition }) => partition === 1)?.high === '2' &&
        completed.length === 2
      );
    });

    const location = { topic: deadLetterTopic, partition: 1, offset: '1' };

    try {
      await fixture.closeApp(consumers);
      const receipt = await operator.get(KafkaReplayService).replay(location);

      expect(receipt).toMatchObject({
        outcome: 'published',
        deadLetter: location,
        source: { topic, partition: 0, offset: '1' },
        groupId: failedGroup,
        messageId,
        processId,
        destination: { topic: replayTopic, partition: 0, offset: '0' },
      });
      expect(info).toHaveBeenCalledWith(
        expect.objectContaining({
          ...receipt,
          ...loggedIdentity,
          action: 'replay',
          status: 'published',
        }),
      );

      failing = false;
      await fixture.startApp([PaymentEvents], {
        consumeReplay: true,
        mode: 'CONSUMER',
        startPosition: 'LATEST',
      });
      await waitForKafka(() =>
        debug.mock.calls.some(([entry]) => {
          const log = entry as { topic?: string; status?: string };

          return log?.topic === replayTopic && log.status === 'processed';
        }),
      );

      expect(recovered).toEqual([
        {
          amount: 101,
          context: expect.objectContaining({
            topic: replayTopic,
            key,
            metadata: expect.objectContaining({
              messageId,
              processId,
            }),
          }),
        },
      ]);
      expect(completed.map(({ amount }) => amount)).toEqual([100, 101]);

      const firstDelivery = completed[0].metadata;

      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({
          messageId: firstDelivery.messageId,
          processId: firstDelivery.processId,
          action: 'send',
          status: 'sent',
          topic,
        }),
      );
      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({
          messageId: firstDelivery.messageId,
          processId: firstDelivery.processId,
          action: 'receive',
          status: 'processed',
          topic,
          groupId: completedGroup,
        }),
      );
      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({
          ...loggedIdentity,
          action: 'send',
          status: 'sent',
          topic,
        }),
      );
      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({
          ...loggedIdentity,
          action: 'receive',
          status: 'processed',
          topic: replayTopic,
          groupId: failedGroup,
          partition: 0,
          offset: '0',
          attempts: 1,
          durationMs: expect.any(Number),
        }),
      );
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          ...loggedIdentity,
          action: 'receive',
          status: 'retry',
          attempts: 1,
        }),
      );
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({
          ...loggedIdentity,
          action: 'dead-letter',
          status: 'written',
          attempts: 2,
        }),
      );

      const logs = JSON.stringify(
        [debug, info, warn, error].flatMap((log) => log.mock.calls),
      );

      for (const sensitive of [
        key,
        messageId,
        processId,
        'fake-customer-profile',
        'fake-bearer-token',
        'fake-customer-password',
        'raw-error-with-fake-token',
      ]) {
        expect(logs).not.toContain(sensitive);
      }
    } finally {
      debug.mockRestore();
      info.mockRestore();
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it('reports replay failures and allows an operator to replay a failed replay record', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId();
    const deadLetterTopic = `${topic}.${groupId}.dlt`;
    const replayTopic = `${topic}.${groupId}.replay`;
    const original = { topic: deadLetterTopic, partition: 0, offset: '0' };
    const observed: string[] = [];
    let failing = true;

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic)
      onPaid(_: PaymentPaidDto, context: KafkaMessageContext) {
        observed.push(context.topic);

        if (failing) {
          throw new KafkaNonRetryableError('Payment could not be completed');
        }
      }
    }

    await fixture.createTopic(topic);
    await fixture.createTopic(deadLetterTopic);
    const consumer = await fixture.startApp([PaymentEvents], {
      mode: 'CONSUMER',
    });
    const operator = await fixture.startApp([], { mode: 'PRODUCER' });
    const replay = operator.get(KafkaReplayService);

    await operator.get(KafkaService).publish(
      topic,
      { amount: 101 },
      {
        key: 'booking-42',
        messageId: 'payment-101',
      },
    );

    const deadLetterHasOffset = async (offset: string) => {
      const [partition] =
        await fixture.admin.fetchTopicOffsets(deadLetterTopic);

      return partition.high === offset;
    };

    await waitForKafka(() => deadLetterHasOffset('1'));

    const missing = { ...original, offset: '1' };
    const sendFailure = {
      outcome: 'send-failed',
      deadLetter: original,
      source: { topic, partition: 0, offset: '0' },
      destination: { topic: replayTopic },
      groupId,
      messageId: 'payment-101',
    };
    const log = jest.spyOn(Logger.prototype, 'log');

    try {
      await expect(replay.replay(missing)).rejects.toMatchObject({
        history: { outcome: 'not-found', deadLetter: missing },
      });
      await expect(replay.replay(original)).rejects.toMatchObject({
        history: sendFailure,
      });
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({
          ...sendFailure,
          messageId:
            'sha256:0c058922f91707cca334b53c53327b4ee17f0a60ffe2b97e90a2258be7ae29e8',
        }),
      );
      expect(await fixture.admin.listTopics()).not.toContain(replayTopic);
    } finally {
      log.mockRestore();
    }

    await fixture.closeApp(consumer);
    await fixture.createTopic(replayTopic);
    await fixture.startApp([PaymentEvents], {
      mode: 'CONSUMER',
      consumeReplay: true,
      startPosition: 'LATEST',
    });
    await replay.replay(original);
    await waitForKafka(() => deadLetterHasOffset('2'));

    const failedReplay = { ...original, offset: '1' };
    const [destination] = await fixture.admin.fetchTopicOffsets(replayTopic);

    expect(destination.high).toBe('1');
    expect(observed).toEqual([topic, replayTopic]);

    failing = false;
    const receipt = await replay.replay(failedReplay);

    expect(receipt).toMatchObject({
      outcome: 'published',
      deadLetter: failedReplay,
      source: { topic: replayTopic, partition: 0, offset: '0' },
      destination: { topic: replayTopic, partition: 0, offset: '1' },
      groupId,
      messageId: 'payment-101',
    });

    await waitForKafka(() => observed.length === 3);

    expect(observed).toEqual([topic, replayTopic, replayTopic]);
  });
});
