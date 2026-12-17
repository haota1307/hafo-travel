import {
  Inject,
  Injectable,
  type INestMicroservice,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { KafkaContext } from '@nestjs/microservices';
import { Kafka } from 'kafkajs';

import { KafkaConnection } from './kafka-connection';
import { KafkaDeadLetter } from './kafka-dead-letter';
import { KafkaDrain } from './kafka-drain';
import { dispatchKafkaMessage } from './kafka-dispatcher';
import {
  KafkaGroupServer,
  type KafkaGroupConsumer,
} from './kafka-group-server';
import {
  KafkaHandlerRegistry,
  type KafkaHandlerRegistration,
} from './kafka-handler.registry';
import { logKafka } from './kafka-logging';
import { KafkaLatestOffsets } from './kafka-latest-offsets';
import type { KafkaRecordContext } from './kafka-message';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

interface KafkaPartitionRetry extends Omit<KafkaRecordContext, 'key'> {
  nextAttempt: number;
  timer?: NodeJS.Timeout;
}

interface KafkaAssignment {
  retries: Map<string, KafkaPartitionRetry>;
  latest?: KafkaLatestOffsets;
  generation: number;
  partitions: Record<string, number[]>;
}

@Injectable()
export class KafkaConsumer implements OnApplicationBootstrap, OnModuleDestroy {
  readonly connections = new Map<INestMicroservice, KafkaConnection>();
  private readonly drain = new KafkaDrain();
  private readonly assignments = new Map<KafkaGroupConsumer, KafkaAssignment>();
  private discovered = false;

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

    for (const [groupId, handlers] of groups) {
      const server = new KafkaGroupServer(
        this.options,
        groupId,
        async (consumer, start) => {
          const reportFailure = (error: unknown) =>
            connection.reportFailure(error);
          const latest =
            this.options.startPosition === 'LATEST'
              ? new KafkaLatestOffsets(
                  this.kafka,
                  consumer,
                  groupId,
                  [...handlers.keys()],
                  this.drain,
                  reportFailure,
                )
              : undefined;

          this.trackAssignment(consumer, latest);
          consumer.on(consumer.events.CRASH, ({ payload }) =>
            reportFailure(payload.error),
          );

          if (latest) {
            await latest.start(start);
          } else {
            await start();
          }
        },
      );
      const app = await server.createMicroservice(
        handlers.values(),
        this.options.consumeReplay === true,
        (handler, value, context) =>
          this.drain.track(() => this.consume(handler, value, context)),
      );
      const connection = new KafkaConnection(
        this.options,
        async () => {
          await server.close();

          if (this.drain.accepting) {
            try {
              await app.listen();
            } catch (error) {
              await server.close();

              throw error;
            }
          }
        },
        { role: 'consumer', groupId },
      );

      this.connections.set(app, connection);
    }

    this.discovered = true;

    await Promise.all(
      [...this.connections.values()].map((connection) => connection.start()),
    );
  }

  async onModuleDestroy(): Promise<void> {
    const timeoutMs = this.options.shutdownTimeoutMs ?? 30000;
    const timeout = setTimeout(() => this.drain.abort(), timeoutMs);

    for (const connection of this.connections.values()) {
      connection.stop();
      void this.drain.track(() => connection.waitForOperation());
    }

    const draining = this.drain.stop(timeoutMs);

    for (const { retries } of this.assignments.values()) {
      for (const retry of retries.values()) {
        clearTimeout(retry.timer);
      }
    }

    try {
      await draining;
      await this.drain.waitFor(
        Promise.all(
          [...this.connections.entries()].map(async ([app, connection]) => {
            await connection.waitForOperation();
            await app.close();
          }),
        ),
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private trackAssignment(
    consumer: KafkaGroupConsumer,
    latest?: KafkaLatestOffsets,
  ): void {
    const assignment: KafkaAssignment = {
      retries: new Map(),
      generation: 0,
      partitions: {},
      latest,
    };
    const { retries } = assignment;

    this.assignments.set(consumer, assignment);
    consumer.on(
      consumer.events.GROUP_JOIN,
      ({ payload: { memberAssignment } }) => {
        assignment.generation += 1;
        assignment.partitions = memberAssignment;

        for (const [key, retry] of retries) {
          if (!memberAssignment[retry.topic]?.includes(retry.partition)) {
            clearTimeout(retry.timer);
            consumer.resume([
              { topic: retry.topic, partitions: [retry.partition] },
            ]);
            retries.delete(key);
          }
        }
      },
    );

    const release = () => {
      for (const retry of retries.values()) {
        clearTimeout(retry.timer);
      }

      retries.clear();
      this.assignments.delete(consumer);
    };

    consumer.on(consumer.events.STOP, release);
    consumer.on(consumer.events.DISCONNECT, release);
  }

  private async consume(
    handler: KafkaHandlerRegistration,
    value: Buffer | null,
    context: KafkaContext,
  ): Promise<void> {
    const consumer = context.getConsumer();
    const assignment = this.assignments.get(consumer);

    if (!assignment) {
      return;
    }

    const { generation, retries, latest } = assignment;
    const isActive = () =>
      this.assignments.has(consumer) &&
      generation === assignment.generation &&
      !this.drain.signal.aborted;
    const topic = context.getTopic();
    const partition = context.getPartition();
    const { offset, key } = context.getMessage();
    const position = { topic, partition, offset };
    const record = { ...position, key };

    try {
      if (latest && !(await latest.accepts(record))) {
        return;
      }

      if (!this.drain.accepting || !isActive()) {
        return;
      }

      const partitionKey = `${topic}:${partition}`;
      const { groupId, topic: sourceTopic } = handler;
      const partitions = [{ topic, partitions: [partition] }];
      const retry = retries.get(partitionKey);
      const attempt = retry?.offset === offset ? retry.nextAttempt : 1;
      const started = performance.now();

      const result = await this.drain.waitFor(
        dispatchKafkaMessage(
          handler,
          value,
          record,
          attempt,
          isActive,
          this.drain.signal,
        ),
      );

      if (!isActive() || !result || result.status === 'interrupted') {
        return;
      }

      const trace = {
        ...position,
        groupId,
        messageId: result.metadata?.messageId,
        processId: result.metadata?.processId,
        attempts: attempt,
      };

      if (result.status === 'retry') {
        if (!this.drain.accepting) {
          return;
        }

        consumer.pause(partitions);

        const timer = setTimeout(() => {
          if (this.drain.accepting && this.assignments.has(consumer)) {
            consumer.seek(position);
            consumer.resume(partitions);
          }
        }, result.delayMs).unref();

        retries.set(partitionKey, {
          ...position,
          nextAttempt: attempt + 1,
          timer,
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
            this.deadLetter.write(groupId, sourceTopic, record, value, result),
          ));

        if (!isActive()) {
          return;
        }

        if (!acknowledged) {
          consumer.pause(partitions);
          retries.set(partitionKey, { ...position, nextAttempt: 1 });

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

      await context.getHeartbeat()();

      if (!isActive()) {
        return;
      }

      await consumer.commitOffsets([
        {
          topic,
          partition,
          offset: (BigInt(offset) + 1n).toString(),
        },
      ]);

      if (result.status === 'processed') {
        logKafka('debug', 'receive', 'processed', {
          ...trace,
          durationMs: performance.now() - started,
        });
      }
    } finally {
      if (
        this.drain.accepting &&
        this.assignments.has(consumer) &&
        generation !== assignment.generation &&
        assignment.partitions[topic]?.includes(partition)
      ) {
        consumer.seek(position);
      }
    }
  }
}
