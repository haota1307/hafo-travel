import { Injectable } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaRetryableError,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka handler retries', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('holds the offset after an unclassified failure while the other partition advances', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const received: number[] = [];

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic, { failurePolicy: 'PAUSE_PARTITION' })
      onPaid({ amount }: PaymentPaidDto) {
        received.push(amount);

        if (amount === 101) {
          throw new Error('Unclassified payment error');
        }
      }
    }

    await fixture.createTopic(topic, 2);
    const app = await fixture.startApp([PaymentEvents]);
    const kafka = app.get(KafkaService);

    await kafka.publish(topic, { amount: 101 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 102 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 200 }, { key: 'booking-3' });

    await waitForKafka(async () => {
      const [committed] = await fixture.admin.fetchOffsets({
        groupId: fixture.groupId(),
        topics: [topic],
      });

      return committed.partitions.some(
        ({ partition, offset }) => partition === 1 && offset === '1',
      );
    }, 5000);

    expect(received.filter((amount) => amount !== 200)).toEqual([101]);
    const [committed] = await fixture.admin.fetchOffsets({
      groupId: fixture.groupId(),
      topics: [topic],
    });

    expect(committed.partitions).toContainEqual(
      expect.objectContaining({ partition: 0, offset: '-1' }),
    );
  });

  it('retries a safe transient failure with its original ID while another partition advances', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const received: { amount: number; id: string }[] = [];

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic, { retry: { initialDelayMs: 3000, jitter: 0 } })
      onPaid({ amount }: PaymentPaidDto, { metadata }: KafkaMessageContext) {
        received.push({ amount, id: metadata.messageId });

        if (amount === 101 && received.length === 1) {
          throw new KafkaRetryableError('Temporary dependency failure');
        }
      }
    }

    await fixture.createTopic(topic, 2);
    const app = await fixture.startApp([PaymentEvents]);
    const kafka = app.get(KafkaService);

    await kafka.publish(
      topic,
      { amount: 101 },
      { key: 'booking-1', messageId: 'payment-101' },
    );
    await waitForKafka(() => received.length === 1);

    await kafka.publish(
      topic,
      { amount: 102 },
      { key: 'booking-1', messageId: 'payment-102' },
    );
    await kafka.publish(
      topic,
      { amount: 200 },
      { key: 'booking-3', messageId: 'payment-200' },
    );

    await waitForKafka(() => received.length >= 4);

    expect(received).toEqual([
      { amount: 101, id: 'payment-101' },
      { amount: 200, id: 'payment-200' },
      { amount: 101, id: 'payment-101' },
      { amount: 102, id: 'payment-102' },
    ]);
  });

  it('exhausts the four default attempts and retains the failed record for restart', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const received: number[] = [];
    let failing = true;

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic, { failurePolicy: 'PAUSE_PARTITION' })
      onPaid({ amount }: PaymentPaidDto) {
        received.push(amount);

        if (amount === 101 && failing) {
          throw new KafkaRetryableError('Dependency is still unavailable');
        }
      }
    }

    await fixture.createTopic(topic, 2);
    const app = await fixture.startApp([PaymentEvents]);
    const kafka = app.get(KafkaService);

    await kafka.publish(topic, { amount: 101 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 102 }, { key: 'booking-1' });
    await waitForKafka(() => received.length >= 4, 15000);

    await kafka.publish(topic, { amount: 200 }, { key: 'booking-3' });
    await waitForKafka(() => received.includes(200));

    expect(received).toEqual([101, 101, 101, 101, 200]);

    await fixture.closeApp(app);
    failing = false;

    await fixture.startApp([PaymentEvents]);
    await waitForKafka(() => received.includes(102));

    expect(received.slice(5).filter((amount) => amount !== 200)).toEqual([
      101, 102,
    ]);
  });
});
