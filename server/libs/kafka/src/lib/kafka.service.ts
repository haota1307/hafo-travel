import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { getProcessId } from '@common/utils/string.util';

import { logKafka } from './kafka-logging';
import { assertKafkaKey, encodeKafkaMessage } from './kafka-message';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';
import { kafkaProcessContext } from './kafka-process-context';
import { KafkaProducer } from './kafka-producer';
import {
  getKafkaTopic,
  type KafkaTopic,
  type KafkaTopicKind,
} from './kafka-topic';

export interface KafkaPublishOptions {
  key: string;
  messageId?: string;
  processId?: string;
  correlationId?: string;
  causationId?: string;
}

@Injectable()
export class KafkaService {
  constructor(
    private readonly producer: KafkaProducer,
    @Inject(KAFKA_OPTIONS) private readonly options: KafkaModuleOptions,
  ) {}

  publish<Payload extends object>(
    topic: KafkaTopic<Payload, 'event'>,
    payload: NoInfer<Payload>,
    options: KafkaPublishOptions,
  ): Promise<void> {
    return this.send(topic, 'event', payload, options);
  }

  sendCommand<Payload extends object>(
    topic: KafkaTopic<Payload, 'command'>,
    payload: NoInfer<Payload>,
    options: KafkaPublishOptions,
  ): Promise<void> {
    return this.send(topic, 'command', payload, options);
  }

  private async send(
    topic: string,
    kind: KafkaTopicKind,
    payload: object,
    options: KafkaPublishOptions,
  ): Promise<void> {
    const key = options?.key;
    const started = performance.now();

    assertKafkaKey(key);

    const { type, version } = getKafkaTopic(topic, kind);
    const {
      messageId = randomUUID(),
      processId = kafkaProcessContext.getStore() ?? getProcessId(),
      correlationId,
      causationId,
    } = options;

    const value = await encodeKafkaMessage(topic, payload, {
      messageId,
      type,
      version,
      source: this.options.clientId,
      timestamp: new Date().toISOString(),
      processId,
      correlationId,
      causationId,
    });

    const [ack] = await this.producer
      .send(topic, { key, value })
      .catch((error: unknown) => {
        logKafka('error', 'send', 'failed', {
          topic,
          messageId,
          processId,
          durationMs: performance.now() - started,
        });

        throw error;
      });

    logKafka('debug', 'send', 'sent', {
      topic,
      messageId,
      processId,
      partition: ack?.partition,
      offset: ack?.baseOffset,
      durationMs: performance.now() - started,
    });
  }
}
