import { type Consumer, type Kafka, KafkaJSProtocolError } from 'kafkajs';

import { KafkaConnectionError } from './kafka-connection.error';
import type { KafkaDrain } from './kafka-drain';

export class KafkaLatestOffsets {
  private assignment?: Promise<void>;
  private starting = false;

  constructor(
    private readonly kafka: Kafka,
    private readonly consumer: Consumer,
    private readonly groupId: string,
    private readonly topics: string[],
    private readonly drain: KafkaDrain,
    private readonly reportFailure: (error: unknown) => void,
  ) {
    consumer.on(
      consumer.events.GROUP_JOIN,
      ({ payload: { memberAssignment } }) =>
        this.onAssignment(memberAssignment),
    );
    consumer.on(consumer.events.DISCONNECT, () => {
      this.assignment = undefined;
    });
  }

  async start(run: () => Promise<void>): Promise<void> {
    this.starting = true;

    try {
      await run();

      while (this.assignment && this.drain.accepting) {
        const pending = this.assignment;

        await this.drain.waitFor(pending);

        if (pending === this.assignment) {
          break;
        }
      }
    } catch (error) {
      await this.consumer.disconnect();

      throw error;
    } finally {
      this.starting = false;
    }
  }

  async consume(work: () => Promise<void>): Promise<void> {
    const pending = this.assignment;
    const initialized = await pending?.then(
      () => true,
      () => false,
    );

    if (initialized && pending === this.assignment) {
      await work();
    }
  }

  private onAssignment(
    memberAssignment: Record<string, number[]>,
  ): Promise<void> {
    const pending: Promise<void> = this.initializeOffsets(
      memberAssignment,
      () => pending === this.assignment && this.drain.accepting,
    );
    this.assignment = pending;

    return pending.catch(async (error: unknown) => {
      if (
        !this.starting &&
        pending === this.assignment &&
        this.drain.accepting
      ) {
        try {
          await this.consumer.disconnect();
        } finally {
          this.reportFailure(error);
        }
      }
    });
  }

  private async initializeOffsets(
    memberAssignment: Record<string, number[]>,
    isCurrent: () => boolean,
  ): Promise<void> {
    const topics = this.topics.filter(
      (topic) => memberAssignment[topic]?.length,
    );

    if (topics.length === 0) {
      return;
    }

    const admin = this.kafka.admin({ retry: { retries: 0 } });

    try {
      await admin.connect();

      const committed = await admin.fetchOffsets({
        groupId: this.groupId,
        topics,
      });
      const initialOffsets = (
        await Promise.all(
          committed.map(async ({ topic, partitions }) => {
            const assigned = memberAssignment[topic];
            const uncommitted = partitions.filter(
              ({ partition, offset }) =>
                offset === '-1' && assigned.includes(partition),
            );

            if (uncommitted.length === 0) {
              return [];
            }

            const offsets = await admin.fetchTopicOffsets(topic);

            return offsets
              .filter(({ partition }) =>
                uncommitted.some((entry) => entry.partition === partition),
              )
              .map(({ partition, high }) => ({
                topic,
                partition,
                offset: high,
              }));
          }),
        )
      ).flat();

      if (!isCurrent() || initialOffsets.length === 0) {
        return;
      }

      await this.consumer.commitOffsets(initialOffsets);

      if (isCurrent()) {
        for (const offset of initialOffsets) {
          this.consumer.seek(offset);
        }
      }
    } catch (error) {
      if (!isCurrent()) {
        return;
      }

      if (
        error instanceof KafkaJSProtocolError &&
        [
          'ILLEGAL_GENERATION',
          'UNKNOWN_MEMBER_ID',
          'REBALANCE_IN_PROGRESS',
        ].includes(error.type)
      ) {
        throw new KafkaConnectionError('unavailable');
      }

      throw error;
    } finally {
      await admin.disconnect();
    }
  }
}
