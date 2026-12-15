import { randomUUID } from 'node:crypto';
import type { Consumer, Kafka, KafkaMessage, Message } from 'kafkajs';

import { kafkaConnectionFailure } from './kafka-connection.error';
import { KAFKA_ACKS_ALL, kafkaProducerOptions } from './kafka-producer-options';
import type { KafkaReplayLocation } from './kafka-replay-record';

const REPLAY_READ_TIMEOUT_MS = 10000;
const REPLAY_SEND_TIMEOUT_MS = 5000;

async function withReplayDeadline<T>(
  timeoutMs: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const { signal } = controller;
  let timeout: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      work(signal),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(signal.reason);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function isRetainedOffset(kafka: Kafka, location: KafkaReplayLocation) {
  const admin = kafka.admin({ retry: { retries: 0 } });

  try {
    await admin.connect();
    const partitions = await admin.fetchTopicOffsets(location.topic);
    const partition = partitions.find(
      ({ partition }) => partition === location.partition,
    );
    const offset = BigInt(location.offset);

    return (
      partition !== undefined &&
      offset >= BigInt(partition.low) &&
      offset < BigInt(partition.high)
    );
  } catch (error) {
    if (kafkaConnectionFailure(error).kind === 'missing-topic') {
      return false;
    }

    throw error;
  } finally {
    await admin.disconnect();
  }
}

function readPartitionRecord(
  consumer: Consumer,
  location: KafkaReplayLocation,
  signal: AbortSignal,
): Promise<KafkaMessage | undefined> {
  const offset = BigInt(location.offset);
  let positioned = false;

  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    });
    consumer.on(consumer.events.CRASH, ({ payload }) => reject(payload.error));

    void consumer
      .run({
        autoCommit: false,
        eachBatchAutoResolve: false,
        eachBatch: async ({ batch, isStale, pause }) => {
          if (!positioned || isStale()) {
            return;
          }

          if (batch.partition !== location.partition) {
            pause();

            return;
          }

          const record = batch.messages.find(
            (message) => BigInt(message.offset) >= offset,
          );

          if (record) {
            resolve(record.offset === location.offset ? record : undefined);
          }
        },
      })
      .then(() => {
        signal.throwIfAborted();
        consumer.seek(location);
        positioned = true;
      })
      .catch(reject);
  });
}

export function readKafkaReplayRecord(
  kafka: Kafka,
  location: KafkaReplayLocation,
): Promise<KafkaMessage | undefined> {
  return withReplayDeadline(REPLAY_READ_TIMEOUT_MS, async (signal) => {
    if (!(await isRetainedOffset(kafka, location))) {
      return undefined;
    }

    signal.throwIfAborted();

    const consumer = kafka.consumer({
      groupId: `manual-replay-${randomUUID()}`,
      allowAutoTopicCreation: false,
      maxWaitTimeInMs: 250,
      retry: { retries: 0, restartOnFailure: async () => false },
    });

    try {
      await consumer.connect();
      await consumer.subscribe({
        topics: [location.topic],
        fromBeginning: true,
      });
      signal.throwIfAborted();

      return await readPartitionRecord(consumer, location, signal);
    } finally {
      await consumer.disconnect();
    }
  });
}

export function publishKafkaReplay(
  kafka: Kafka,
  topic: string,
  message: Message,
) {
  return withReplayDeadline(REPLAY_SEND_TIMEOUT_MS, async (signal) => {
    const producer = kafka.producer({
      ...kafkaProducerOptions,
      retry: { retries: 1 },
    });

    try {
      await producer.connect();
      signal.throwIfAborted();

      return await producer.send({
        topic,
        acks: KAFKA_ACKS_ALL,
        timeout: REPLAY_SEND_TIMEOUT_MS,
        messages: [message],
      });
    } finally {
      await producer.disconnect();
    }
  });
}
