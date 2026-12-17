import { Inject, Injectable } from '@nestjs/common';
import type { ClientKafka } from '@nestjs/microservices';
import { lastValueFrom, timeout } from 'rxjs';

import type { KafkaDispatchFailure } from './kafka-dispatcher';
import { logKafka } from './kafka-logging';
import { type KafkaRecordContext, parseKafkaEnvelope } from './kafka-message';
import {
  DEAD_LETTER_TIMEOUT_MS,
  KAFKA_DEAD_LETTER_PRODUCER,
} from './kafka-producer-options';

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
export class KafkaDeadLetter {
  constructor(
    @Inject(KAFKA_DEAD_LETTER_PRODUCER) private readonly producer: ClientKafka,
  ) {}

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

    try {
      await lastValueFrom(
        this.producer
          .emit(deadLetterTopic, { key, value: JSON.stringify(record) })
          .pipe(timeout(DEAD_LETTER_TIMEOUT_MS)),
      );
    } catch {
      logKafka(
        'warn',
        'dead-letter',
        'write-failed',
        { ...trace, durationMs: performance.now() - started },
        'Kafka dead letter write failed. Source offset retained',
      );

      return false;
    }

    logKafka('error', 'dead-letter', 'written', {
      ...trace,
      durationMs: performance.now() - started,
    });

    return true;
  }
}
