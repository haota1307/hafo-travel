import { setTimeout as delay } from 'node:timers/promises';

import { Injectable } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka shutdown', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it.each([true, false])(
    'drains completed work and redelivers unfinished work (finish: %s)',
    async (finish) => {
      const topic = defineKafkaTopic(
        fixture.topic('paid'),
        'event',
        PaymentPaidDto,
      );
      let release!: () => void;
      const blocked = new Promise<void>((resolve) => {
        release = resolve;
      });
      let signal: AbortSignal | undefined;
      let block = true;

      @Injectable()
      class PaymentEvents {
        readonly amounts: number[] = [];

        @KafkaEvent(topic)
        async onPayment(
          { amount }: PaymentPaidDto,
          context: KafkaMessageContext,
        ) {
          this.amounts.push(amount);

          if (amount === 100 && block) {
            signal = context.signal;
            await blocked;
          }
        }
      }

      await fixture.createTopic(topic);
      const producer = await fixture.startApp([], { mode: 'PRODUCER' });
      const kafka = producer.get(KafkaService);
      const first = await fixture.startApp([PaymentEvents], {
        shutdownTimeoutMs: 300,
      });
      const received = first.get(PaymentEvents).amounts;

      await kafka.publish(topic, { amount: 100 }, { key: 'booking' });
      await kafka.publish(topic, { amount: 101 }, { key: 'booking' });
      await waitForKafka(() => received.includes(100));
      const closing = fixture.closeApp(first);

      if (finish) {
        await delay(50);
        release();
      }

      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        await Promise.race([
          closing,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('shutdown timed out')),
              3000,
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);

        if (!finish) {
          release();
        }
      }

      expect(signal?.aborted).toBe(!finish);
      expect(received).toEqual([100]);
      block = false;
      release();
      const restarted = await fixture.startApp([PaymentEvents]);
      const resumed = restarted.get(PaymentEvents).amounts;
      await waitForKafka(() => resumed.includes(101));
      expect(resumed).toEqual(finish ? [101] : [100, 101]);
    },
  );
});
