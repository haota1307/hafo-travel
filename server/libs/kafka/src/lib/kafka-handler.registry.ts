import { Injectable } from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';

import {
  KAFKA_HANDLER,
  type KafkaFailurePolicy,
  type KafkaHandlerMetadata,
} from './kafka-handler.decorator';
import type { KafkaMessageContext } from './kafka-message';
import { type KafkaRetryPolicy, resolveKafkaRetryPolicy } from './kafka-retry';
import { getKafkaTopic } from './kafka-topic';

type KafkaHandler = (payload: unknown, context: KafkaMessageContext) => unknown;

interface KafkaHandlerRegistration {
  handle: KafkaHandler;
  retry: KafkaRetryPolicy;
  failurePolicy: KafkaFailurePolicy;
}

@Injectable()
export class KafkaHandlerRegistry {
  private readonly groups = new Map<
    string,
    Map<string, KafkaHandlerRegistration>
  >();

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  discover(
    defaultGroupId: string,
  ): ReadonlyMap<string, ReadonlyMap<string, KafkaHandlerRegistration>> {
    this.groups.clear();

    for (const { instance } of this.discovery.getProviders()) {
      if (!instance || typeof instance !== 'object') {
        continue;
      }

      const prototype = Object.getPrototypeOf(instance);

      if (!prototype) {
        continue;
      }

      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const method: KafkaHandler = prototype[name];
        const metadata: KafkaHandlerMetadata | undefined = Reflect.getMetadata(
          KAFKA_HANDLER,
          method,
        );

        if (!metadata) {
          continue;
        }

        const {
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
          this.groups.get(groupId) ??
          new Map<string, KafkaHandlerRegistration>();

        if (handlers.has(topic)) {
          throw new Error(
            `Duplicate Kafka handler for topic "${topic}" in group "${groupId}"`,
          );
        }

        handlers.set(topic, {
          handle: method.bind(instance),
          retry: resolveKafkaRetryPolicy(metadata.retry),
          failurePolicy,
        });
        this.groups.set(groupId, handlers);
      }
    }

    return this.groups;
  }

  get(topic: string, groupId: string): KafkaHandlerRegistration {
    const handler = this.groups.get(groupId)?.get(topic);

    if (!handler) {
      throw new Error(
        `No Kafka handler for topic "${topic}" in group "${groupId}"`,
      );
    }

    return handler;
  }
}
