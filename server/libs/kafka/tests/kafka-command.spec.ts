import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, Min } from 'class-validator';

import {
  defineKafkaTopic,
  KafkaCommand,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaMessageValidationError,
  KafkaModule,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';
import { ProducerNetwork } from './kafka-producer-network';

class CollectPaymentDto {
  @IsInt()
  @Min(1)
  amount!: number;
}

describe('Kafka business commands', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('acknowledges sending while the recipient is still processing the command', async () => {
    const groupId = fixture.groupId('payment');
    const topic = defineKafkaTopic(
      fixture.topic('collect-payment', 'command'),
      'command',
      CollectPaymentDto,
      groupId,
    );
    const received: {
      payload: CollectPaymentDto;
      context: KafkaMessageContext;
    }[] = [];
    let finishPayment: () => void = () => undefined;
    const payment = new Promise<void>((resolve) => {
      finishPayment = resolve;
    });
    let collected = false;

    @Injectable()
    class PaymentCommands {
      @KafkaCommand(topic)
      async collect(payload: CollectPaymentDto, context: KafkaMessageContext) {
        received.push({ payload, context });
        await payment;
        collected = true;
      }
    }

    await fixture.createTopic(topic);

    await fixture.startApp([PaymentCommands], { groupId });
    const sender = await fixture.startApp([], { mode: 'PRODUCER' });

    try {
      await sender.get(KafkaService).sendCommand(
        topic,
        { amount: 450000 },
        {
          key: 'booking-42',
          messageId: 'payment-request-42',
          processId: 'checkout-42',
        },
      );
      await waitForKafka(() => received.length === 1);

      expect(collected).toBe(false);
      expect(received).toEqual([
        {
          payload: { amount: 450000 },
          context: expect.objectContaining({
            topic,
            key: 'booking-42',
            metadata: expect.objectContaining({
              messageId: 'payment-request-42',
              processId: 'checkout-42',
              source: fixture.options().clientId,
            }),
          }),
        },
      ]);
    } finally {
      finishPayment();
    }

    await waitForKafka(() => collected);
  });

  it('rejects an unacknowledged command and preserves its identity on retry', async () => {
    const network = new ProducerNetwork();
    const groupId = fixture.groupId('payment');
    const topic = defineKafkaTopic(
      fixture.topic('collect-payment', 'command'),
      'command',
      CollectPaymentDto,
      groupId,
    );
    const options = {
      key: 'booking-42',
      messageId: 'payment-request-42',
      processId: 'checkout-42',
      correlationId: 'reservation-42',
      causationId: 'booking-created-42',
    };
    const received: KafkaMessageContext[] = [];

    @Injectable()
    class PaymentCommands {
      @KafkaCommand(topic)
      collect(_: CollectPaymentDto, context: KafkaMessageContext) {
        received.push(context);
      }
    }

    await fixture.createTopic(topic);
    await fixture.startApp([PaymentCommands], { mode: 'CONSUMER', groupId });

    const sender = await Test.createTestingModule({
      imports: [
        KafkaModule.forRootAsync({
          useFactory: async () =>
            fixture.options({
              mode: 'PRODUCER',
              groupId: undefined,
              socketFactory: network.socketFactory,
              retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
            }),
        }),
      ],
    }).compile();
    const send = (kafka: KafkaService) =>
      kafka.sendCommand(topic, { amount: 450000 }, options);

    try {
      await sender.init();
      network.dropAcknowledgementFor = options.messageId;

      await expect(send(sender.get(KafkaService))).rejects.toMatchObject({
        kind: 'unavailable',
      });
      await waitForKafka(() => received.length === 1);
    } finally {
      await sender.close();
    }

    const restarted = await fixture.startApp([], { mode: 'PRODUCER' });

    await send(restarted.get(KafkaService));
    await waitForKafka(() => received.length >= 2);

    const { key, ...metadata } = options;

    expect(received).toMatchObject(
      ['0', '1'].map((offset) => ({
        topic,
        offset,
        key,
        metadata: { ...metadata, source: fixture.options().clientId },
      })),
    );
    expect(await fixture.admin.listTopics()).not.toContain(`${topic}.reply`);
  });

  it('rejects a second recipient group even in a separate application', async () => {
    const groupId = fixture.groupId('payment');
    const otherGroup = fixture.groupId('notification');
    const topic = defineKafkaTopic(
      fixture.topic('collect-payment', 'command'),
      'command',
      CollectPaymentDto,
      groupId,
    );

    @Injectable()
    class PaymentCommands {
      @KafkaCommand(topic)
      collect(payload: CollectPaymentDto) {
        return payload;
      }
    }

    @Injectable()
    class OtherCommands {
      @KafkaCommand(topic, { groupId: otherGroup })
      collect(payload: CollectPaymentDto) {
        return payload;
      }
    }

    await fixture.createTopic(topic);
    await fixture.startApp([PaymentCommands], { groupId });
    await expect(
      fixture.startApp([PaymentCommands], { groupId: otherGroup }),
    ).rejects.toThrow(`must use group "${groupId}"`);
    await expect(
      fixture.startApp([OtherCommands], { groupId }),
    ).rejects.toThrow(`must use group "${groupId}"`);
  });

  it('rejects command declarations without a unique recipient group', () => {
    const name = fixture.topic('collect-payment', 'command');
    const groupId = fixture.groupId('payment');

    expect(() =>
      defineKafkaTopic(name, 'command', CollectPaymentDto, ' '),
    ).toThrow('Kafka command recipient groupId is required');

    defineKafkaTopic(name, 'command', CollectPaymentDto, groupId);

    expect(() =>
      defineKafkaTopic(name, 'command', CollectPaymentDto, fixture.groupId()),
    ).toThrow('already has a different recipient group');
  });

  it('rejects interchanging event and command topics when registering or sending', async () => {
    const event = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const command = defineKafkaTopic(
      fixture.topic('collect-payment', 'command'),
      'command',
      CollectPaymentDto,
      fixture.groupId('payment'),
    );
    const app = await fixture.startApp([], { enabled: false });
    const kafka = app.get(KafkaService);

    expect(() => KafkaCommand(event as never)).toThrow(
      'must be a command topic',
    );
    expect(() => KafkaEvent(command as never)).toThrow(
      'must be an event topic',
    );
    await expect(
      kafka.sendCommand(
        event as never,
        { amount: 450000 },
        { key: 'booking-42' },
      ),
    ).rejects.toThrow('must be a command topic');
    await expect(
      kafka.publish(
        command as never,
        { amount: 450000 },
        { key: 'booking-42' },
      ),
    ).rejects.toThrow('must be an event topic');
  });

  it('rejects an invalid command payload or key before writing to Kafka', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('collect-payment', 'command'),
      'command',
      CollectPaymentDto,
      fixture.groupId('payment'),
    );

    await fixture.createTopic(topic);

    const app = await fixture.startApp([], { mode: 'PRODUCER' });
    const kafka = app.get(KafkaService);

    await expect(
      kafka.sendCommand(topic, { amount: -1 }, { key: 'booking-42' }),
    ).rejects.toThrow(KafkaMessageValidationError);
    await expect(
      kafka.sendCommand(topic, { amount: 450000 }, { key: ' ' }),
    ).rejects.toThrow('Kafka message key is required');
    expect(await fixture.admin.fetchTopicOffsets(topic)).toEqual([
      expect.objectContaining({ partition: 0, offset: '0' }),
    ]);
  });
});
