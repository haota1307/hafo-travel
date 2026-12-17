import { Injectable } from '@nestjs/common';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

describe('Kafka consumer offsets', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it.each([
    { startPosition: undefined, restartPosition: 'LATEST', backlog: [100] },
    { startPosition: 'LATEST', restartPosition: 'EARLIEST', backlog: [] },
    { startPosition: 'LATEST', restartPosition: 'LATEST', backlog: [] },
  ] as const)(
    'honors startPosition $startPosition for a new group and retains progress with $restartPosition after restart',
    async ({ startPosition, restartPosition, backlog }) => {
      const topic = defineKafkaTopic(
        fixture.topic('paid'),
        'event',
        PaymentPaidDto,
      );
      const groupId = fixture.groupId();

      @Injectable()
      class PaymentEvents {
        readonly amounts: number[] = [];

        @KafkaEvent(topic)
        onPayment({ amount }: { amount: number }) {
          this.amounts.push(amount);
        }
      }

      await fixture.createTopic(topic);
      const producer = await fixture.startApp([], { mode: 'PRODUCER' });
      const kafka = producer.get(KafkaService);
      const publish = (amount: number) =>
        kafka.publish(topic, { amount }, { key: 'booking-1' });

      await publish(100);
      const initialOptions = { ...fixture.options(), startPosition };
      const first = await fixture.startApp([PaymentEvents], initialOptions);
      const { amounts } = first.get(PaymentEvents);

      await publish(200);
      await waitForKafka(() => amounts.includes(200));

      const [partition] = await fixture.admin.fetchTopicOffsets(topic);
      await waitForKafka(async () => {
        const [committed] = await fixture.admin.fetchOffsets({
          groupId,
          topics: [topic],
        });

        return committed.partitions[0].offset === partition.high;
      });
      expect(amounts.filter((amount) => amount !== 200)).toEqual(backlog);

      await fixture.closeApp(first);
      await publish(300);

      const restartOptions = {
        ...fixture.options(),
        startPosition: restartPosition,
      };
      const restarted = await fixture.startApp([PaymentEvents], restartOptions);
      const resumed = restarted.get(PaymentEvents);

      await waitForKafka(() => resumed.amounts.includes(300));
      expect(resumed.amounts).toEqual([300]);
    },
  );

  it('uses LATEST when retention invalidates a committed offset alongside Replay', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('expired'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId();
    const amounts: number[] = [];

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic)
      onPayment({ amount }: PaymentPaidDto) {
        amounts.push(amount);
      }
    }

    await fixture.createTopic(topic);
    await fixture.createTopic(`${topic}.${groupId}.replay`);
    const producer = await fixture.startApp([], { mode: 'PRODUCER' });
    const publish = (amount: number) =>
      producer
        .get(KafkaService)
        .publish(topic, { amount }, { key: 'booking-1' });

    await publish(100);
    await publish(200);
    await publish(300);
    await fixture.admin.setOffsets({
      groupId,
      topic,
      partitions: [{ partition: 0, offset: '1' }],
    });
    await fixture.admin.deleteTopicRecords({
      topic,
      partitions: [{ partition: 0, offset: '2' }],
    });

    await fixture.startApp([PaymentEvents], {
      groupId,
      startPosition: 'LATEST',
      consumeReplay: true,
    });
    await publish(400);
    await waitForKafka(() => amounts.includes(400));

    expect(amounts).toEqual([400]);
  });

  it('redelivers the first unfinished message after restarting a LATEST group', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('latest-interruption'),
      'event',
      PaymentPaidDto,
    );
    const options = {
      groupId: fixture.groupId(),
      startPosition: 'LATEST',
      shutdownTimeoutMs: 100,
    } as const;
    let interrupt = true;

    @Injectable()
    class PaymentEvents {
      readonly amounts: number[] = [];

      @KafkaEvent(topic)
      async onPayment(
        { amount }: PaymentPaidDto,
        { signal }: KafkaMessageContext,
      ) {
        this.amounts.push(amount);

        if (interrupt) {
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => resolve(), { once: true }),
          );
        }
      }
    }

    await fixture.createTopic(topic);
    const producer = await fixture.startApp([], { mode: 'PRODUCER' });
    const kafka = producer.get(KafkaService);
    await kafka.publish(topic, { amount: 100 }, { key: 'booking-1' });

    const first = await fixture.startApp([PaymentEvents], options);
    await kafka.publish(topic, { amount: 101 }, { key: 'booking-1' });
    await waitForKafka(() => first.get(PaymentEvents).amounts.includes(101));
    expect(first.get(PaymentEvents).amounts).toEqual([101]);
    await fixture.closeApp(first);

    interrupt = false;
    const restarted = await fixture.startApp([PaymentEvents], options);
    await kafka.publish(topic, { amount: 102 }, { key: 'booking-1' });

    const resumed = restarted.get(PaymentEvents).amounts;
    await waitForKafka(() => resumed.includes(102));
    expect(resumed).toEqual([101, 102]);
  });

  it('keeps post-start messages when LATEST consumers share a group', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('latest-rebalance'),
      'event',
      PaymentPaidDto,
    );
    const options = {
      groupId: fixture.groupId(),
      startPosition: 'LATEST',
    } as const;

    @Injectable()
    class PaymentEvents {
      readonly amounts: number[] = [];

      @KafkaEvent(topic)
      onPayment({ amount }: PaymentPaidDto) {
        this.amounts.push(amount);
      }
    }

    await fixture.createTopic(topic, 2);
    const producer = await fixture.startApp([], { mode: 'PRODUCER' });
    const kafka = producer.get(KafkaService);
    await kafka.publish(topic, { amount: 100 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 200 }, { key: 'booking-3' });

    const first = await fixture.startApp([PaymentEvents], options);
    const secondStarting = fixture.startApp([PaymentEvents], options);
    await kafka.publish(topic, { amount: 101 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 201 }, { key: 'booking-3' });
    const second = await secondStarting;
    const firstAmounts = first.get(PaymentEvents).amounts;
    const secondAmounts = second.get(PaymentEvents).amounts;
    await waitForKafka(() =>
      [101, 201].every(
        (amount) =>
          firstAmounts.includes(amount) || secondAmounts.includes(amount),
      ),
    );

    await kafka.publish(topic, { amount: 102 }, { key: 'booking-1' });
    await kafka.publish(topic, { amount: 202 }, { key: 'booking-3' });
    await waitForKafka(() =>
      [102, 202].every(
        (amount) =>
          firstAmounts.includes(amount) || secondAmounts.includes(amount),
      ),
    );

    expect(firstAmounts).not.toContain(100);
    expect(firstAmounts).not.toContain(200);
    expect(secondAmounts).not.toContain(100);
    expect(secondAmounts).not.toContain(200);
    expect(
      firstAmounts.filter((amount) => amount === 102 || amount === 202),
    ).toHaveLength(1);
    expect(
      secondAmounts.filter((amount) => amount === 102 || amount === 202),
    ).toHaveLength(1);
  });

  it('redelivers an interrupted handler and preserves committed progress across partitions', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId();
    let releaseInterruption!: () => void;
    const interruption = new Promise<void>((resolve) => {
      releaseInterruption = resolve;
    });
    let interrupt = true;

    @Injectable()
    class PaymentEvents {
      readonly received: { amount: number; partition: number }[] = [];

      @KafkaEvent(topic)
      async onPayment(
        { amount }: { amount: number },
        { partition }: KafkaMessageContext,
      ) {
        this.received.push({ amount, partition });

        if (amount === 101 && interrupt) {
          await interruption;
          throw new Error('Payment handler interrupted');
        }
      }
    }

    await fixture.createTopic(topic, 2);
    const producer = await fixture.startApp([], { mode: 'PRODUCER' });
    const kafka = producer.get(KafkaService);
    const publish = (amount: number, key: string) =>
      kafka.publish(topic, { amount }, { key });
    const fetchOffsets = async () => {
      const [committed] = await fixture.admin.fetchOffsets({
        groupId,
        topics: [topic],
      });

      return new Map(
        committed.partitions.map(({ partition, offset }) => [
          partition,
          offset,
        ]),
      );
    };

    const first = await fixture.startApp([PaymentEvents]);
    const { received } = first.get(PaymentEvents);

    try {
      await publish(100, 'booking-1');
      await publish(200, 'booking-3');
      await publish(201, 'booking-3');
      await waitForKafka(async () => {
        const offsets = await fetchOffsets();

        return offsets.get(0) === '1' && offsets.get(1) === '2';
      });

      await publish(101, 'booking-1');
      await publish(102, 'booking-1');
      await waitForKafka(() => received.some(({ amount }) => amount === 101));

      expect(await fetchOffsets()).toEqual(
        new Map([
          [0, '1'],
          [1, '2'],
        ]),
      );
      expect(received).not.toContainEqual({ amount: 102, partition: 0 });

      const closing = fixture.closeApp(first);
      releaseInterruption();
      await closing;
    } finally {
      releaseInterruption();
    }

    interrupt = false;
    await publish(202, 'booking-3');

    const restarted = await fixture.startApp([PaymentEvents]);
    const resumed = restarted.get(PaymentEvents).received;
    await waitForKafka(() => resumed.length >= 3);

    expect(resumed.filter(({ partition }) => partition === 0)).toEqual([
      { amount: 101, partition: 0 },
      { amount: 102, partition: 0 },
    ]);
    expect(resumed.filter(({ partition }) => partition === 1)).toEqual([
      { amount: 202, partition: 1 },
    ]);
  });
});
