import { Injectable } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';

import {
  KafkaHandlers,
  type KafkaFailurePolicy,
} from './kafka-handler.decorator';
import type { KafkaMessageContext } from './kafka-message';
import { type KafkaRetryPolicy, resolveKafkaRetryPolicy } from './kafka-retry';
import { getKafkaTopic } from './kafka-topic';

type KafkaHandler = (payload: unknown, context: KafkaMessageContext) => unknown;

export interface KafkaHandlerRegistration {
  topic: string;
  groupId: string;
  handle: KafkaHandler;
  retry: KafkaRetryPolicy;
  failurePolicy: KafkaFailurePolicy;
}

@Injectable()
export class KafkaHandlerRegistry {
  constructor(private readonly discovery: DiscoveryService) {}

  discover(
    defaultGroupId: string,
  ): ReadonlyMap<string, ReadonlyMap<string, KafkaHandlerRegistration>> {
    const groups = new Map<string, Map<string, KafkaHandlerRegistration>>();

    const candidates = [
      ...this.discovery.getControllers(),
      ...this.discovery.getProviders(),
    ];

    for (const candidate of candidates) {
      const { instance, isAlias } = candidate;

      if (isAlias || !instance || typeof instance !== 'object') {
        continue;
      }

      const registrations = this.discovery.getMetadataByDecorator(
        KafkaHandlers,
        candidate,
      );

      for (const metadata of registrations ?? []) {
        const {
          method,
          topic,
          groupId = defaultGroupId,
          failurePolicy = 'DEAD_LETTER',
        } = metadata;

        if (typeof groupId !== 'string' || groupId.trim().length === 0) {
          throw new Error(
            `Kafka handler groupId is required for topic "${topic}"`,
          );
        }

        if (
          failurePolicy !== 'DEAD_LETTER' &&
          failurePolicy !== 'PAUSE_PARTITION'
        ) {
          throw new Error(`Invalid Kafka failure policy for topic "${topic}"`);
        }

        const { kind, recipientGroupId } = getKafkaTopic(topic);

        if (kind === 'command' && groupId !== recipientGroupId) {
          throw new Error(
            `Kafka command handler for topic "${topic}" must use group "${recipientGroupId}"`,
          );
        }

        const handlers =
          groups.get(groupId) ?? new Map<string, KafkaHandlerRegistration>();

        if (handlers.has(topic)) {
          throw new Error(
            `Duplicate Kafka handler for topic "${topic}" in group "${groupId}"`,
          );
        }

        handlers.set(topic, {
          topic,
          groupId,
          handle: (instance[method] as KafkaHandler).bind(instance),
          retry: resolveKafkaRetryPolicy(metadata.retry),
          failurePolicy,
        });
        groups.set(groupId, handlers);
      }
    }

    return groups;
  }
}
