import { SetMetadata } from '@nestjs/common';

import type { KafkaRetryOptions } from './kafka-retry';
import { getKafkaTopic, type KafkaTopic } from './kafka-topic';

export const KAFKA_HANDLER = Symbol('KAFKA_HANDLER');

export type KafkaFailurePolicy = 'DEAD_LETTER' | 'PAUSE_PARTITION';

export interface KafkaHandlerOptions {
  groupId?: string;
  retry?: KafkaRetryOptions;
  failurePolicy?: KafkaFailurePolicy;
}

export interface KafkaHandlerMetadata extends KafkaHandlerOptions {
  topic: string;
}

export function KafkaEvent(
  topic: KafkaTopic<object, 'event'>,
  options: KafkaHandlerOptions = {},
): MethodDecorator {
  getKafkaTopic(topic, 'event');

  return SetMetadata(KAFKA_HANDLER, { ...options, topic });
}

export function KafkaCommand(
  topic: KafkaTopic<object, 'command'>,
  options: KafkaHandlerOptions = {},
): MethodDecorator {
  getKafkaTopic(topic, 'command');

  return SetMetadata(KAFKA_HANDLER, { ...options, topic });
}
