import { type KafkaOptions, Transport } from '@nestjs/microservices';
import { Partitioners, type ProducerConfig } from 'kafkajs';

import { kafkaClientConfig, type KafkaModuleOptions } from './kafka.options';

export const KAFKA_PRODUCER = Symbol('KAFKA_PRODUCER');
export const KAFKA_DEAD_LETTER_PRODUCER = Symbol('KAFKA_DEAD_LETTER_PRODUCER');
export const DEAD_LETTER_TIMEOUT_MS = 5000;

export const kafkaProducerOptions = {
  idempotent: true,
  allowAutoTopicCreation: false,
  createPartitioner: Partitioners.DefaultPartitioner,
} satisfies ProducerConfig;

export const KAFKA_ACKS_ALL = -1;

export function kafkaProducerClient(
  options: KafkaModuleOptions,
  role: 'producer' | 'dead-letter' = 'producer',
): KafkaOptions {
  const deadLetter = role === 'dead-letter';
  const retries = deadLetter ? 1 : Math.max(options.retry?.retries ?? 5, 1);

  return {
    transport: Transport.KAFKA,
    options: {
      client: kafkaClientConfig(options),
      postfixId: '',
      producerOnlyMode: true,
      producer: { ...kafkaProducerOptions, retry: { retries } },
      send: {
        acks: KAFKA_ACKS_ALL,
        ...(deadLetter ? { timeout: DEAD_LETTER_TIMEOUT_MS } : {}),
      },
    },
  };
}
