import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { type Consumer, type EachBatchPayload, Kafka } from 'kafkajs';

import { KafkaConnection } from './kafka-connection';
import { KafkaDeadLetter } from './kafka-dead-letter';
import { KafkaDrain } from './kafka-drain';
import { KafkaDispatcher } from './kafka-dispatcher';
import { KafkaHandlerRegistry } from './kafka-handler.registry';
import { logKafka } from './kafka-logging';
import { KafkaLatestOffsets } from './kafka-latest-offsets';
import { kafkaReplaySuffix, kafkaReplayTopic } from './kafka-replay-record';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

interface KafkaPartitionRetry {
  topic: string;
  partition: number;
  offset: string;
  nextAttempt: number;
  timer: NodeJS.Timeout;
  resume: () => void;
}

@Injectable()
export class KafkaConsumer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly consumers = new Map<Consumer, KafkaConnection>();
  private readonly drain = new KafkaDrain();
  private readonly retries = new Map<
    Consumer,
    Map<string, KafkaPartitionRetry>
  >();
  private discovered = false;

  get connections(): ReadonlyMap<Consumer, KafkaConnection> {
    return this.consumers;
  }

  get discovering(): boolean {
    return (
      this.options.enabled !== false &&
      this.options.mode !== 'PRODUCER' &&
      !this.discovered
    );
  }

  constructor(
    private readonly kafka: Kafka,
    @Inject(KAFKA_OPTIONS) private readonly options: KafkaModuleOptions,
    private readonly registry: KafkaHandlerRegistry,
    private readonly dispatcher: KafkaDispatcher,
    private readonly deadLetter: KafkaDeadLetter,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.options.enabled === false || this.options.mode === 'PRODUCER') {
      return;
    }

    const defaultGroupId = this.options.groupId;

    if (!defaultGroupId) {
      throw new Error('Kafka groupId is required when consuming');
    }

    const groups = this.registry.discover(defaultGroupId);
    const latest = this.options.startPosition === 'LATEST';

    for (const [groupId, handlers] of groups) {
      const consumer = this.kafka.consumer({
        groupId,
        allowAutoTopicCreation: false,
        maxWaitTimeInMs: 250,
        retry: {
          ...this.options.retry,
          ...(latest ? { retries: 0 } : {}),
          restartOnFailure: async () => false,
        },
      });
      const latestOffsets = latest
        ? new KafkaLatestOffsets(
            this.kafka,
            consumer,
            groupId,
            [...handlers.keys()],
            this.drain,
            (error) => connection.reportFailure(error),
          )
        : undefined;

      const connect = async () => {
        await consumer.connect();

        if (!this.drain.accepting) {
          await consumer.disconnect();

          return;
        }

        await consumer.subscribe({
          topics: [...handlers.keys()],
          fromBeginning: !latest,
        });

        if (this.options.consumeReplay) {
          await consumer.subscribe({
            topics: [...handlers.keys()].map((topic) =>
              kafkaReplayTopic(topic, groupId),
            ),
            fromBeginning: true,
          });
        }

        if (!this.drain.accepting) {
          await consumer.disconnect();

          return;
        }

        const run = () =>
          consumer.run({
            autoCommit: false,
            eachBatchAutoResolve: false,
            partitionsConsumedConcurrently: 4,
            eachBatch: (batch) => {
              const consume = () => this.consume(consumer, groupId, batch);

              return latestOffsets ? latestOffsets.consume(consume) : consume();
            },
          });

        if (latestOffsets) {
          await latestOffsets.start(run);
        } else {
          await run();
        }
      };
      const connection = new KafkaConnection(this.options, connect, {
        role: 'consumer',
        groupId,
      });

      consumer.on(consumer.events.CRASH, ({ payload }) => {
        connection.reportFailure(payload.error);
      });

      this.consumers.set(consumer, connection);
      this.trackPartitionRetries(consumer);
    }

    this.discovered = true;

    await Promise.all(
      [...this.consumers.values()].map((connection) => connection.start()),
    );
  }

  async onModuleDestroy(): Promise<void> {
    const timeoutMs = this.options.shutdownTimeoutMs ?? 30000;
    const timeout = setTimeout(() => this.drain.abort(), timeoutMs);

    for (const connection of this.consumers.values()) {
      connection.stop();
      void this.drain.track(() => connection.waitForOperation());
    }

    const draining = this.drain.stop(timeoutMs);
    this.clearRetryTimers();

    try {
      await draining;
      await this.drain.waitFor(
        Promise.all(
          [...this.consumers.entries()].map(async ([consumer, connection]) => {
            await this.drain.waitFor(connection.waitForOperation());
            await consumer.disconnect();
          }),
        ),
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private trackPartitionRetries(consumer: Consumer): void {
    const retries = new Map<string, KafkaPartitionRetry>();

    this.retries.set(consumer, retries);
    consumer.on(
      consumer.events.GROUP_JOIN,
      ({ payload: { memberAssignment } }) => {
        for (const [key, retry] of retries) {
          if (memberAssignment[retry.topic]?.includes(retry.partition)) {
            continue;
          }

          clearTimeout(retry.timer);
          retry.resume();
          retries.delete(key);
        }
      },
    );
    consumer.on(consumer.events.DISCONNECT, () => {
      for (const { timer } of retries.values()) {
        clearTimeout(timer);
      }

      retries.clear();
    });
  }

  private clearRetryTimers(): void {
    for (const retries of this.retries.values()) {
      for (const { timer } of retries.values()) {
        clearTimeout(timer);
      }

      retries.clear();
    }
  }

  private consume(
    consumer: Consumer,
    groupId: string,
    batch: EachBatchPayload,
  ): Promise<void> {
    return this.drain.track(() => this.consumeBatch(consumer, groupId, batch));
  }

  private async consumeBatch(
    consumer: Consumer,
    groupId: string,
    {
      batch,
      heartbeat,
      isRunning,
      isStale,
      pause,
      resolveOffset,
    }: EachBatchPayload,
  ): Promise<void> {
    const { topic, partition, messages } = batch;
    const isActive = () =>
      isRunning() && !isStale() && !this.drain.signal.aborted;
    const retries = this.retries.get(consumer);
    const partitionKey = `${topic}:${partition}`;
    const replaySuffix = kafkaReplaySuffix(groupId);
    const sourceTopic = topic.endsWith(replaySuffix)
      ? topic.slice(0, -replaySuffix.length)
      : topic;

    for (const message of messages) {
      if (!this.drain.accepting || !isActive() || !retries) {
        return;
      }

      const retry = retries.get(partitionKey);
      const attempt = retry?.offset === message.offset ? retry.nextAttempt : 1;
      const started = performance.now();
      const record = {
        topic,
        partition,
        offset: message.offset,
        key: message.key,
      };

      const result = await this.drain.waitFor(
        this.dispatcher.dispatch(
          sourceTopic,
          message.value,
          record,
          groupId,
          attempt,
          isActive,
          this.drain.signal,
        ),
      );

      if (!isActive() || !result || result.status === 'interrupted') {
        return;
      }

      const trace = {
        topic,
        groupId,
        partition,
        offset: message.offset,
        messageId: result.metadata?.messageId,
        processId: result.metadata?.processId,
        attempts: attempt,
      };

      if (result.status === 'retry') {
        if (!this.drain.accepting) {
          return;
        }

        const resume = pause();
        const timer = setTimeout(resume, result.delayMs).unref();

        retries.set(partitionKey, {
          topic,
          partition,
          offset: message.offset,
          nextAttempt: attempt + 1,
          timer,
          resume,
        });
        logKafka('warn', 'receive', 'retry', {
          ...trace,
          delayMs: result.delayMs,
          durationMs: performance.now() - started,
        });

        return;
      }

      retries.delete(partitionKey);

      if (result.status === 'failed') {
        const acknowledged =
          result.failurePolicy === 'DEAD_LETTER' &&
          (await this.drain.waitFor(
            this.deadLetter.write(
              groupId,
              sourceTopic,
              record,
              message.value,
              result,
            ),
          ));

        if (!isActive()) {
          return;
        }

        if (!acknowledged) {
          pause();

          if (result.failurePolicy === 'PAUSE_PARTITION') {
            logKafka('error', 'receive', 'paused', {
              ...trace,
              attempts: result.attempts,
              errorCode: result.errorCode,
              durationMs: performance.now() - started,
            });
          }

          return;
        }
      }

      await heartbeat();

      if (!isActive()) {
        return;
      }

      await consumer.commitOffsets([
        {
          topic,
          partition,
          offset: (BigInt(message.offset) + 1n).toString(),
        },
      ]);
      resolveOffset(message.offset);

      if (result.status === 'processed') {
        logKafka('debug', 'receive', 'processed', {
          ...trace,
          durationMs: performance.now() - started,
        });
      }
    }
  }
}
