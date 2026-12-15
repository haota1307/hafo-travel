import { Injectable } from '@nestjs/common';
import { IsInt } from 'class-validator';

import {
  defineKafkaTopic,
  KafkaEvent,
  type KafkaMessageContext,
  type KafkaPublishOptions,
  KafkaService,
} from '@common/kafka';

import { KafkaFixture, PaymentPaidDto, waitForKafka } from './kafka-fixture';

class BookingChangedDto {
  @IsInt()
  revision!: number;
}

describe('Kafka consumer groups', () => {
  let fixture: KafkaFixture;

  beforeEach(() => {
    fixture = new KafkaFixture();
  });

  afterEach(async () => {
    await fixture.close();
  });

  it('delivers the same event to separate groups in one application', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const booking: unknown[] = [];
    const notification: unknown[] = [];

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic)
      updateBooking(payload: unknown) {
        booking.push(payload);
      }

      @KafkaEvent(topic, { groupId: fixture.groupId('notification') })
      sendNotification(payload: unknown) {
        notification.push(payload);
      }
    }

    await fixture.createTopic(topic);

    const app = await fixture.startApp([PaymentEvents]);

    await app.get(KafkaService).publish(
      topic,
      { amount: 450000 },
      {
        key: 'booking-42',
      },
    );
    await waitForKafka(() => booking.length === 1 && notification.length === 1);

    expect(booking).toEqual([{ amount: 450000 }]);
    expect(notification).toEqual([{ amount: 450000 }]);
  });

  it('rejects two handlers for the same topic and group at startup', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('paid'),
      'event',
      PaymentPaidDto,
    );
    const groupId = fixture.groupId();

    @Injectable()
    class PaymentEvents {
      @KafkaEvent(topic)
      updateBooking(payload: unknown) {
        return payload;
      }

      @KafkaEvent(topic, { groupId })
      duplicateHandler(payload: unknown) {
        return payload;
      }
    }

    await expect(fixture.startApp([PaymentEvents])).rejects.toThrow(
      `Duplicate Kafka handler for topic "${topic}" in group "${groupId}"`,
    );
  });

  it('shares partitions between instances and delivers updates in order for each key', async () => {
    const topic = defineKafkaTopic(
      fixture.topic('changed'),
      'event',
      BookingChangedDto,
    );
    const keys = Array.from(
      { length: 15 },
      (_, index) => `booking-${index + 1}`,
    );
    const groupId = fixture.groupId();

    @Injectable()
    class BookingEvents {
      readonly received: {
        payload: { revision: number };
        context: KafkaMessageContext;
      }[] = [];

      @KafkaEvent(topic)
      handleUpdate(
        payload: { revision: number },
        context: KafkaMessageContext,
      ) {
        this.received.push({ payload, context });
      }
    }

    await fixture.createTopic(topic, 3);

    const first = await fixture.startApp([BookingEvents]);
    const second = await fixture.startApp([BookingEvents]);

    await waitForKafka(async () => {
      const { groups } = await fixture.admin.describeGroups([groupId]);
      const [group] = groups;

      return group?.state === 'Stable' && group.members.length === 2;
    });

    const kafka = first.get(KafkaService);

    for (const key of keys) {
      await kafka.publish(topic, { revision: 1 }, { key });
      await kafka.publish(topic, { revision: 2 }, { key });
    }

    const firstReceived = first.get(BookingEvents).received;
    const secondReceived = second.get(BookingEvents).received;

    await waitForKafka(
      () => firstReceived.length + secondReceived.length >= 2 * keys.length,
    );

    const firstPartitions = new Set(
      firstReceived.map(({ context }) => context.partition),
    );
    const secondPartitions = new Set(
      secondReceived.map(({ context }) => context.partition),
    );
    const received = [...firstReceived, ...secondReceived];

    expect(firstPartitions.size).toBeGreaterThan(0);
    expect(secondPartitions.size).toBeGreaterThan(0);
    expect(
      [...firstPartitions].filter((partition) =>
        secondPartitions.has(partition),
      ),
    ).toEqual([]);
    expect(received).toHaveLength(2 * keys.length);

    for (const key of keys) {
      const updates = received.filter(({ context }) => context.key === key);

      expect(updates.map(({ payload }) => payload.revision)).toEqual([1, 2]);
      expect(
        new Set(updates.map(({ context }) => context.partition)).size,
      ).toBe(1);
    }
  });

  it('rejects a missing key before publishing', async () => {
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
        .publish(topic, { amount: 450000 }, {} as KafkaPublishOptions),
    ).rejects.toThrow('Kafka message key is required');
  });
});
