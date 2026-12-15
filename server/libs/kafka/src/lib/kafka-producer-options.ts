import { Partitioners, type ProducerConfig } from 'kafkajs';

export const kafkaProducerOptions = {
  idempotent: true,
  allowAutoTopicCreation: false,
  createPartitioner: Partitioners.DefaultPartitioner,
} satisfies ProducerConfig;

export const KAFKA_ACKS_ALL = -1;
