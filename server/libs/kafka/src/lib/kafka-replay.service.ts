import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Kafka } from 'kafkajs';

import { logKafka } from './kafka-logging';
import { publishKafkaReplay, readKafkaReplayRecord } from './kafka-replay-io';
import {
  decodeKafkaReplayRecord,
  isKafkaReplayLocation,
  type KafkaReplayLocation,
} from './kafka-replay-record';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

const replayFailureMessages = {
  disabled: 'Kafka is disabled',
  'invalid-location': 'Invalid Kafka dead letter location',
  'not-found': 'Kafka dead letter record was not found',
  'invalid-record':
    'Kafka dead letter record is invalid or is ineligible for replay',
  'read-failed': 'Kafka dead letter record could not be read',
  'send-failed': 'Kafka replay was not acknowledged by the broker',
} as const;

type KafkaReplayFailure = keyof typeof replayFailureMessages;

interface KafkaReplayAttempt {
  replayId: string;
  deadLetter?: KafkaReplayLocation;
  source?: KafkaReplayLocation;
  groupId?: string;
  messageId?: string;
  processId?: string;
  destination?: { topic: string; partition?: number; offset?: string };
}

interface KafkaReplayProgress extends KafkaReplayAttempt {
  started: number;
}

interface KafkaReplayFailureHistory extends KafkaReplayAttempt {
  outcome: KafkaReplayFailure;
  completedAt: string;
}

export interface KafkaReplayReceipt extends KafkaReplayAttempt {
  deadLetter: KafkaReplayLocation;
  source: KafkaReplayLocation;
  groupId: string;
  destination: { topic: string; partition: number; offset?: string };
  outcome: 'published';
  completedAt: string;
}

export class KafkaReplayError extends Error {
  constructor(readonly history: KafkaReplayFailureHistory) {
    super(replayFailureMessages[history.outcome]);
    this.name = 'KafkaReplayError';
  }
}

@Injectable()
export class KafkaReplayService {
  constructor(
    private readonly kafka: Kafka,
    @Inject(KAFKA_OPTIONS) private readonly options: KafkaModuleOptions,
  ) {}

  async replay(location: KafkaReplayLocation): Promise<KafkaReplayReceipt> {
    const started = performance.now();
    const attempt: KafkaReplayProgress = { replayId: randomUUID(), started };

    if (!isKafkaReplayLocation(location)) {
      this.fail(attempt, 'invalid-location');
    }

    const { topic, partition, offset } = location;
    const deadLetter = { topic, partition, offset };
    attempt.deadLetter = deadLetter;

    if (this.options.enabled === false) {
      this.fail(attempt, 'disabled');
    }

    const message = await readKafkaReplayRecord(this.kafka, deadLetter).catch(
      () => this.fail(attempt, 'read-failed'),
    );

    if (!message) {
      this.fail(attempt, 'not-found');
    }

    let decoded: ReturnType<typeof decodeKafkaReplayRecord>;

    try {
      decoded = decodeKafkaReplayRecord(message, deadLetter.topic);
    } catch {
      this.fail(attempt, 'invalid-record');
    }

    const {
      source,
      replayTopic,
      groupId,
      messageId,
      processId,
      key,
      value,
      invalidMessage,
    } = decoded;
    const sending = {
      ...attempt,
      deadLetter,
      source,
      groupId,
      messageId,
      processId,
      destination: { topic: replayTopic },
    };

    const [ack] = await publishKafkaReplay(this.kafka, replayTopic, {
      key,
      value,
    }).catch(() => this.fail(sending, 'send-failed', invalidMessage));

    if (!ack) {
      this.fail(sending, 'send-failed', invalidMessage);
    }

    const receipt: KafkaReplayReceipt = {
      replayId: attempt.replayId,
      deadLetter,
      source,
      groupId,
      messageId,
      processId,
      destination: {
        topic: replayTopic,
        partition: ack.partition,
        offset: ack.baseOffset,
      },
      outcome: 'published',
      completedAt: new Date().toISOString(),
    };

    this.logHistory(receipt, started, invalidMessage);

    return receipt;
  }

  private fail(
    { started, ...attempt }: KafkaReplayProgress,
    outcome: KafkaReplayFailure,
    invalidMessage = false,
  ): never {
    const history = {
      ...attempt,
      outcome,
      completedAt: new Date().toISOString(),
    };

    this.logHistory(history, started, invalidMessage);

    throw new KafkaReplayError(history);
  }

  private logHistory(
    history: KafkaReplayReceipt | KafkaReplayFailureHistory,
    started: number,
    invalidMessage: boolean,
  ): void {
    logKafka(
      'log',
      'replay',
      history.outcome,
      {
        ...history,
        messageId: invalidMessage ? undefined : history.messageId,
        processId: invalidMessage ? undefined : history.processId,
        durationMs: performance.now() - started,
      },
      'Kafka replay attempt completed',
    );
  }
}
