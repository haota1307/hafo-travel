import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Kafka, type Message, type Producer } from 'kafkajs';

import type { KafkaDispatchFailure } from './kafka-dispatcher';
import { logKafka } from './kafka-logging';
import { type KafkaRecordContext, parseKafkaEnvelope } from './kafka-message';
import { KAFKA_ACKS_ALL, kafkaProducerOptions } from './kafka-producer-options';

const DEAD_LETTER_TIMEOUT_MS = 5000;

export interface KafkaDeadLetterRecord {
  topic: string;
  groupId: string;
  partition: number;
  offset: string;
  key: string | null;
  value: string | null;
  messageId?: string;
  processId?: string;
  attempts: number;
  errorCode: KafkaDispatchFailure['errorCode'];
  failedAt: string;
}

export function kafkaDeadLetterTopic(topic: string, groupId: string): string {
  return `${topic}.${groupId}.dlt`;
}

function readIdentity(
  value: Buffer | null,
): Pick<KafkaDeadLetterRecord, 'messageId' | 'processId'> {
  try {
    const { messageId, processId } = parseKafkaEnvelope(value);

    return {
      messageId:
        typeof messageId === 'string' && messageId.trim()
          ? messageId
          : undefined,
      processId:
        typeof processId === 'string' && processId.trim()
          ? processId
          : undefined,
    };
  } catch {
    return {};
  }
}

@Injectable()
export class KafkaDeadLetter implements OnApplicationShutdown {
  private producer?: Producer;
  private connection?: Promise<void>;
  private closed = false;

  constructor(private readonly kafka: Kafka) {}

  async write(
    groupId: string,
    sourceTopic: string,
    { topic, partition, offset, key }: KafkaRecordContext,
    value: Buffer | null,
    { metadata, attempts, errorCode }: KafkaDispatchFailure,
  ): Promise<boolean> {
    const deadLetterTopic = kafkaDeadLetterTopic(sourceTopic, groupId);
    const started = performance.now();
    const trace = {
      topic,
      groupId,
      partition,
      offset,
      deadLetterTopic,
      errorCode,
      attempts,
      messageId: metadata?.messageId,
      processId: metadata?.processId,
    };
    const { messageId, processId } = metadata ?? readIdentity(value);
    const record: KafkaDeadLetterRecord = {
      topic,
      groupId,
      partition,
      offset,
      key: key?.toString('base64') ?? null,
      value: value?.toString('base64') ?? null,
      messageId,
      processId,
      attempts,
      errorCode,
      failedAt: new Date().toISOString(),
    };
    let timer: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        this.send(deadLetterTopic, { key, value: JSON.stringify(record) }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Kafka dead letter write timed out')),
            DEAD_LETTER_TIMEOUT_MS,
          );
        }),
      ]);
    } catch {
      logKafka(
        'warn',
        'dead-letter',
        'write-failed',
        { ...trace, durationMs: performance.now() - started },
        'Kafka dead letter write failed. Source offset retained',
      );

      return false;
    } finally {
      clearTimeout(timer);
    }

    logKafka('error', 'dead-letter', 'written', {
      ...trace,
      durationMs: performance.now() - started,
    });

    return true;
  }

  async onApplicationShutdown(): Promise<void> {
    this.closed = true;
    await this.producer?.disconnect();
  }

  private async send(topic: string, message: Message): Promise<void> {
    if (this.closed) {
      throw new Error('Kafka dead letter producer is closed');
    }

    const producer = (this.producer ??= this.kafka.producer({
      ...kafkaProducerOptions,
      retry: { retries: 1 },
    }));

    this.connection ??= producer.connect().catch((error: unknown) => {
      this.connection = undefined;

      throw error;
    });
    await this.connection;

    if (this.closed) {
      await producer.disconnect();

      throw new Error('Kafka dead letter producer is closed');
    }

    await producer.send({
      topic,
      acks: KAFKA_ACKS_ALL,
      timeout: DEAD_LETTER_TIMEOUT_MS,
      messages: [message],
    });
  }
}
