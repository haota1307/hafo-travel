import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type DynamicModule,
  type INestApplicationContext,
  Module,
  type Provider,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, Min } from 'class-validator';
import {
  Kafka,
  KafkaJSProtocolError,
  logLevel,
  type IResourceConfigEntry,
} from 'kafkajs';

import { KafkaModule, type KafkaModuleOptions } from '@common/kafka';

export class PaymentPaidDto {
  @IsInt()
  @Min(1)
  amount!: number;
}

export const kafkaTestBrokers = (
  process.env['KAFKA_TEST_BROKERS'] ?? '127.0.0.1:9092'
)
  .split(',')
  .map((broker) => broker.trim());

export async function waitForKafka(
  ready: () => boolean | Promise<boolean>,
  timeoutMs = 10000,
): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  let coordinatorError: KafkaJSProtocolError | undefined;

  do {
    try {
      if (await ready()) {
        return;
      }
    } catch (error) {
      const failure = error instanceof Error ? (error.cause ?? error) : error;

      if (
        !(failure instanceof KafkaJSProtocolError) ||
        ![
          'GROUP_LOAD_IN_PROGRESS',
          'GROUP_COORDINATOR_NOT_AVAILABLE',
          'NOT_COORDINATOR_FOR_GROUP',
        ].includes(failure.type)
      ) {
        throw error;
      }

      coordinatorError = failure;
    }

    await delay(50);
  } while (performance.now() < deadline);

  throw new Error(
    `Kafka condition did not become ready within ${timeoutMs} ms`,
    { cause: coordinatorError },
  );
}

export class KafkaFixture {
  private readonly id = randomUUID().replaceAll('-', '');
  private readonly applications = new Set<INestApplicationContext>();
  private readonly createdTopics = new Set<string>();

  readonly admin = new Kafka({
    clientId: `test-admin-${this.id}`,
    brokers: kafkaTestBrokers,
    logLevel: logLevel.NOTHING,
    retry: { retries: 0 },
  }).admin();

  topic(
    action: string,
    kind: 'event' | 'command' = 'event',
    version = 1,
  ): string {
    return `test${this.id}.${kind}.${action}.v${version}`;
  }

  groupId(name = 'group'): string {
    return `test-${name}-${this.id}`;
  }

  options(overrides: Partial<KafkaModuleOptions> = {}): KafkaModuleOptions {
    return {
      brokers: kafkaTestBrokers,
      clientId: `test-app-${this.id}`,
      groupId: this.groupId(),
      logLevel: logLevel.NOTHING,
      ...overrides,
    };
  }

  async createTopic(
    topic: string,
    numPartitions = 1,
    configEntries?: IResourceConfigEntry[],
  ): Promise<void> {
    await this.admin.connect();
    const created = await this.admin.createTopics({
      topics: [{ topic, numPartitions, replicationFactor: 1, configEntries }],
      waitForLeaders: false,
    });

    if (created && topic.startsWith(`test${this.id}.`)) {
      this.createdTopics.add(topic);
    }

    await waitForKafka(async () => {
      try {
        const { topics } = await this.admin.fetchTopicMetadata({
          topics: [topic],
        });
        const partitions = topics.find(
          ({ name }) => name === topic,
        )?.partitions;

        if (
          partitions?.length !== numPartitions ||
          partitions.some(({ leader }) => leader < 0)
        ) {
          return false;
        }

        const offsets = await this.admin.fetchTopicOffsets(topic);

        return (
          offsets.length === numPartitions &&
          offsets.every(({ low, high }) => low !== '-1' && high !== '-1')
        );
      } catch (error) {
        const failure = error as { type?: string; cause?: { type?: string } };

        if (
          [
            'UNKNOWN_TOPIC_OR_PARTITION',
            'LEADER_NOT_AVAILABLE',
            'NOT_LEADER_FOR_PARTITION',
          ].includes(failure.cause?.type ?? failure.type ?? '')
        ) {
          return false;
        }

        throw error;
      }
    });
  }

  async startApp(
    providers: Provider[] = [],
    overrides: Partial<KafkaModuleOptions> = {},
    imports: DynamicModule[] = [],
  ): Promise<INestApplicationContext> {
    @Module({ providers })
    class BusinessModule {}

    const app = await Test.createTestingModule({
      imports: [
        KafkaModule.forRoot(this.options(overrides)),
        ...imports,
        BusinessModule,
      ],
    }).compile();

    this.applications.add(app);
    await app.init();

    return app;
  }

  async closeApp(app: INestApplicationContext): Promise<void> {
    await app.close();
    this.applications.delete(app);
  }

  async close(): Promise<void> {
    try {
      await Promise.all(
        [...this.applications].map((app) => this.closeApp(app)),
      );

      if (this.createdTopics.size > 0) {
        await this.admin.deleteTopics({ topics: [...this.createdTopics] });
        this.createdTopics.clear();
      }
    } finally {
      await this.admin.disconnect();
    }
  }
}
