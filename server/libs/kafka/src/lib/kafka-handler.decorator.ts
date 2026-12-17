import { DiscoveryService } from '@nestjs/core';

import type { KafkaRetryOptions } from './kafka-retry';
import { getKafkaTopic, type KafkaTopic } from './kafka-topic';

export const KafkaHandlers =
  DiscoveryService.createDecorator<KafkaHandlerMetadata[]>();

export type KafkaFailurePolicy = 'DEAD_LETTER' | 'PAUSE_PARTITION';

export interface KafkaHandlerOptions {
  groupId?: string;
  retry?: KafkaRetryOptions;
  failurePolicy?: KafkaFailurePolicy;
}

interface KafkaHandlerMetadata extends KafkaHandlerOptions {
  topic: string;
  method: string | symbol;
}

function registerHandler(
  topic: string,
  options: KafkaHandlerOptions,
): MethodDecorator {
  return (target, method) => {
    const handlers: KafkaHandlerMetadata[] =
      Reflect.getMetadata(KafkaHandlers.KEY, target.constructor) ?? [];

    KafkaHandlers([...handlers, { ...options, topic, method }])(
      target.constructor,
    );
  };
}

export function KafkaEvent(
  topic: KafkaTopic<object, 'event'>,
  options: KafkaHandlerOptions = {},
): MethodDecorator {
  getKafkaTopic(topic, 'event');

  return registerHandler(topic, options);
}

export function KafkaCommand(
  topic: KafkaTopic<object, 'command'>,
  options: KafkaHandlerOptions = {},
): MethodDecorator {
  getKafkaTopic(topic, 'command');

  return registerHandler(topic, options);
}
