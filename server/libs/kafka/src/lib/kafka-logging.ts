import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';
import { isUUID } from 'class-validator';

import type { KafkaFailureKind } from './kafka-connection.error';
import type { KafkaDispatchFailure } from './kafka-dispatcher';

interface KafkaLogLocation {
  topic: string;
  partition?: number;
  offset?: string;
}

interface KafkaLogFields {
  topic?: string;
  partition?: number;
  offset?: string;
  groupId?: string;
  role?: 'producer' | 'consumer';
  messageId?: string;
  processId?: string;
  attempts?: number;
  delayMs?: number;
  durationMs?: number;
  errorCode?: KafkaDispatchFailure['errorCode'] | KafkaFailureKind;
  deadLetterTopic?: string;
  deadLetter?: KafkaLogLocation;
  source?: KafkaLogLocation;
  destination?: KafkaLogLocation;
  replayId?: string;
  outcome?: string;
  completedAt?: string;
}

const logger = new Logger('Kafka');

function logId(id?: string): string | undefined {
  if (id === undefined || isUUID(id, '4')) {
    return id;
  }

  return `sha256:${createHash('sha256').update(id).digest('hex')}`;
}

function logLocation(
  location?: KafkaLogLocation,
): KafkaLogLocation | undefined {
  if (location) {
    const { topic, partition, offset } = location;

    return {
      topic,
      ...(partition === undefined ? {} : { partition }),
      ...(offset === undefined ? {} : { offset }),
    };
  }

  return undefined;
}

export function logKafka(
  level: 'debug' | 'log' | 'warn' | 'error',
  action: 'send' | 'receive' | 'connection' | 'dead-letter' | 'replay',
  status: string,
  {
    topic,
    partition,
    offset,
    groupId,
    role,
    messageId,
    processId,
    attempts,
    delayMs,
    durationMs,
    errorCode,
    deadLetterTopic,
    deadLetter,
    source,
    destination,
    replayId,
    outcome,
    completedAt,
  }: KafkaLogFields,
  message?: string,
): void {
  const entry = {
    message,
    action,
    status,
    topic,
    partition,
    offset,
    groupId,
    role,
    messageId: logId(messageId),
    processId: logId(processId),
    attempts,
    delayMs,
    durationMs,
    errorCode,
    deadLetterTopic,
    deadLetter: logLocation(deadLetter),
    source: logLocation(source),
    destination: logLocation(destination),
    replayId,
    outcome,
    completedAt,
  };

  logger[level](
    Object.fromEntries(
      Object.entries(entry).filter(([, value]) => value !== undefined),
    ),
  );
}
