import { Injectable } from '@nestjs/common';

import {
  KafkaEvent,
  type KafkaMessageContext,
  KafkaReplayService,
  KafkaRetryableError,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, waitForKafka } from './kafka-fixture';
import { type CaptureResultDto, PaymentExample } from './payment-example';

interface ReceivedResult {
  payload: CaptureResultDto;
  context: KafkaMessageContext;
}

describe('Kafka payment example', () => {
  let fixture: KafkaFixture;
  let example: PaymentExample;

  const command = {
    bookingId: 'booking-42',
    amount: 150000,
    commandKey: 'capture-42',
  };
  const metadata = {
    key: command.bookingId,
    messageId: 'payment-request-42',
    processId: 'checkout-42',
    correlationId: 'booking-flow-42',
  };

  function startBooking(results: ReceivedResult[]) {
    @Injectable()
    class Booking {
      @KafkaEvent(example.resultTopic)
      receive(payload: CaptureResultDto, context: KafkaMessageContext): void {
        results.push({ payload, context });
      }
    }

    return fixture.startApp([Booking], { groupId: fixture.groupId('booking') });
  }

  async function committedOffset(
    topic: string,
    groupId: string,
  ): Promise<string> {
    const [
      {
        partitions: [{ offset }],
      },
    ] = await fixture.admin.fetchOffsets({
      groupId,
      topics: [topic],
    });

    return offset;
  }

  beforeEach(async () => {
    fixture = new KafkaFixture();
    example = new PaymentExample(fixture);
    await example.createTopics();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it.each(['captured', 'declined'] as const)(
    'delivers the %s result independently to Booking and Notification',
    async (outcome) => {
      example.gateway.outcome = outcome;
      const notificationGroup = fixture.groupId('notification');
      const bookingResults: ReceivedResult[] = [];
      const notifications: CaptureResultDto[] = [];

      @Injectable()
      class Notification {
        @KafkaEvent(example.resultTopic)
        receive(payload: CaptureResultDto): void {
          notifications.push(payload);
        }
      }

      const booking = await startBooking(bookingResults);
      await fixture.startApp([Notification], {
        groupId: notificationGroup,
        mode: 'CONSUMER',
      });
      await example.startPayment();
      await booking
        .get(KafkaService)
        .sendCommand(example.commandTopic, command, metadata);

      await waitForKafka(
        () => bookingResults.length === 1 && notifications.length === 1,
      );

      expect(bookingResults).toEqual([
        {
          payload: { ...command, outcome },
          context: expect.objectContaining({
            key: 'booking-42',
            metadata: expect.objectContaining({
              messageId: 'capture-result:payment-request-42',
              processId: 'checkout-42',
              correlationId: 'booking-flow-42',
              causationId: 'payment-request-42',
            }),
          }),
        },
      ]);
      expect(notifications).toEqual([{ ...command, outcome }]);
      expect(example.gateway.charges).toEqual(
        outcome === 'captured' ? ['capture-42'] : [],
      );
      expect(example.gateway.attempts).toEqual(['capture-42']);
      expect(example.deliveries).toHaveLength(1);

      await waitForKafka(
        async () =>
          (await committedOffset(
            example.commandTopic,
            example.paymentGroup,
          )) === '1',
      );
    },
  );

  it('redelivers a command after Payment loses the gateway receipt and restarts', async () => {
    const bookingResults: ReceivedResult[] = [];
    const booking = await startBooking(bookingResults);
    const kafka = booking.get(KafkaService);
    const payment = await example.startPayment();
    example.gateway.loseReceipt = true;

    await kafka.sendCommand(example.commandTopic, command, metadata);
    await waitForKafka(() => example.gateway.charges.length === 1);

    expect(bookingResults).toEqual([]);
    expect(
      await committedOffset(example.commandTopic, example.paymentGroup),
    ).toBe('-1');

    await fixture.closeApp(payment);
    example.gateway.canReconcile = false;
    const unreconciled = await example.startPayment();

    await waitForKafka(() => example.gateway.lookups.length === 2);

    expect(example.gateway.attempts).toEqual(['capture-42']);
    expect(bookingResults).toEqual([]);
    expect(
      await committedOffset(example.commandTopic, example.paymentGroup),
    ).toBe('-1');

    await fixture.closeApp(unreconciled);
    example.gateway.canReconcile = true;
    await example.startPayment();
    await kafka.sendCommand(example.commandTopic, command, metadata);
    await kafka.sendCommand(example.commandTopic, command, {
      ...metadata,
      messageId: 'payment-request-42-resent',
    });

    await waitForKafka(
      async () =>
        bookingResults.length === 1 &&
        (await committedOffset(example.commandTopic, example.paymentGroup)) ===
          '3',
    );

    expect(
      example.deliveries.map(({ offset, metadata: message }) => [
        offset,
        message.messageId,
      ]),
    ).toEqual([
      ['0', 'payment-request-42'],
      ['0', 'payment-request-42'],
      ['0', 'payment-request-42'],
      ['1', 'payment-request-42'],
      ['2', 'payment-request-42-resent'],
    ]);
    expect(example.gateway.lookups).toEqual([
      'capture-42',
      'capture-42',
      'capture-42',
    ]);
    expect(example.gateway.charges).toEqual(['capture-42']);
    expect(example.gateway.attempts).toEqual(['capture-42']);
    expect(bookingResults).toEqual([
      {
        payload: { ...command, outcome: 'captured' },
        context: expect.objectContaining({
          key: 'booking-42',
          metadata: expect.objectContaining({
            messageId: 'capture-result:payment-request-42',
            processId: 'checkout-42',
            causationId: 'payment-request-42',
          }),
        }),
      },
    ]);
  });

  it.each(['retry', 'replay'] as const)(
    'recovers Notification independently of Booking through %s',
    async (recovery) => {
      const bookingResults: ReceivedResult[] = [];
      const notificationResults: ReceivedResult[] = [];
      const notificationGroup = fixture.groupId('notification');
      const deadLetter = `${example.resultTopic}.${notificationGroup}.dlt`;
      const replayTopic = `${example.resultTopic}.${notificationGroup}.replay`;
      let failures = recovery === 'retry' ? 1 : 4;
      const attempts: string[] = [];

      @Injectable()
      class Notification {
        @KafkaEvent(example.resultTopic, {
          retry: { initialDelayMs: 50, jitter: 0 },
        })
        receive(payload: CaptureResultDto, context: KafkaMessageContext): void {
          attempts.push(context.metadata.messageId);

          if (failures > 0) {
            failures--;

            throw new KafkaRetryableError('Notification delivery unavailable');
          }

          notificationResults.push({ payload, context });
        }
      }

      await fixture.createTopic(deadLetter);
      await fixture.createTopic(replayTopic);
      const booking = await startBooking(bookingResults);
      await fixture.startApp([Notification], {
        mode: 'CONSUMER',
        groupId: notificationGroup,
        consumeReplay: true,
      });
      await example.startPayment();

      await booking
        .get(KafkaService)
        .sendCommand(example.commandTopic, command, metadata);
      await waitForKafka(() => bookingResults.length === 1);

      if (recovery === 'replay') {
        await waitForKafka(async () => {
          const [{ high }] = await fixture.admin.fetchTopicOffsets(deadLetter);

          return high === '1';
        });
        expect(notificationResults).toEqual([]);
        expect(attempts).toHaveLength(4);

        const operator = await fixture.startApp([], { mode: 'PRODUCER' });
        const receipt = await operator.get(KafkaReplayService).replay({
          topic: deadLetter,
          partition: 0,
          offset: '0',
        });

        expect(receipt).toMatchObject({
          outcome: 'published',
          groupId: notificationGroup,
          messageId: 'capture-result:payment-request-42',
          processId: 'checkout-42',
          destination: { topic: replayTopic },
        });
      }

      await waitForKafka(
        async () =>
          notificationResults.length === 1 &&
          (await committedOffset(
            recovery === 'replay' ? replayTopic : example.resultTopic,
            notificationGroup,
          )) === '1',
      );

      expect(attempts).toEqual(
        Array<string>(recovery === 'replay' ? 5 : 2).fill(
          'capture-result:payment-request-42',
        ),
      );
      expect(notificationResults).toEqual([
        {
          payload: { ...command, outcome: 'captured' },
          context: expect.objectContaining({
            topic: recovery === 'replay' ? replayTopic : example.resultTopic,
            key: 'booking-42',
            metadata: expect.objectContaining({
              messageId: 'capture-result:payment-request-42',
              processId: 'checkout-42',
              correlationId: 'booking-flow-42',
              causationId: 'payment-request-42',
            }),
          }),
        },
      ]);
      expect(bookingResults).toHaveLength(1);
      expect(example.gateway.charges).toEqual(['capture-42']);
      expect(await fixture.admin.fetchTopicOffsets(deadLetter)).toEqual([
        expect.objectContaining({ high: recovery === 'replay' ? '1' : '0' }),
      ]);
    },
  );
});
