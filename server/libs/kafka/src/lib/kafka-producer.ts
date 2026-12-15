import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  type Admin,
  Kafka,
  type Message,
  type Producer,
  type RecordMetadata,
} from 'kafkajs';

import { KafkaConnection } from './kafka-connection';
import {
  KafkaConnectionError,
  kafkaConnectionFailure,
} from './kafka-connection.error';
import { KAFKA_ACKS_ALL, kafkaProducerOptions } from './kafka-producer-options';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

@Injectable()
export class KafkaProducer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly producer?: Producer;
  private readonly probe?: Admin;
  readonly connection?: KafkaConnection;

  constructor(
    kafka: Kafka,
    @Inject(KAFKA_OPTIONS) options: KafkaModuleOptions,
  ) {
    if (options.enabled === false || options.mode === 'CONSUMER') {
      return;
    }

    const producer = kafka.producer({
      ...kafkaProducerOptions,
      retry: { retries: Math.max(options.retry?.retries ?? 5, 1) },
    });
    const admin = kafka.admin({ retry: { retries: 0 } });

    this.producer = producer;
    this.probe = admin;
    this.connection = new KafkaConnection(
      options,
      async () => {
        await producer.connect();
      },
      { role: 'producer' },
      async () => {
        await admin.describeCluster();
      },
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.connection?.start();
  }

  async send(topic: string, message: Message): Promise<RecordMetadata[]> {
    if (!this.producer || !this.connection) {
      throw new Error('Kafka producer is disabled');
    }

    if (!this.connection.healthy) {
      throw this.connection.error ?? new KafkaConnectionError('unavailable');
    }

    try {
      return await this.producer.send({
        topic,
        acks: KAFKA_ACKS_ALL,
        messages: [message],
      });
    } catch (error) {
      const failure = kafkaConnectionFailure(error);

      if (['unavailable', 'authentication', 'tls'].includes(failure.kind)) {
        this.connection.reportFailure(failure);
      }

      throw failure;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.connection?.stop();
    await this.connection?.waitForOperation();

    await Promise.all([this.producer?.disconnect(), this.probe?.disconnect()]);
  }
}
