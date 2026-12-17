import {
  type BeforeApplicationShutdown,
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { ClientKafka } from '@nestjs/microservices';
import { type Admin, Kafka, type Message, type RecordMetadata } from 'kafkajs';
import { lastValueFrom } from 'rxjs';

import { KafkaConnection } from './kafka-connection';
import {
  KafkaConnectionError,
  kafkaConnectionFailure,
} from './kafka-connection.error';
import { KAFKA_PRODUCER } from './kafka-producer-options';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

@Injectable()
export class KafkaProducer
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly probe?: Admin;
  readonly connection?: KafkaConnection;

  constructor(
    kafka: Kafka,
    @Inject(KAFKA_PRODUCER) private readonly producer: ClientKafka,
    @Inject(KAFKA_OPTIONS) options: KafkaModuleOptions,
  ) {
    if (options.enabled === false || options.mode === 'CONSUMER') {
      return;
    }

    const admin = kafka.admin({ retry: { retries: 0 } });

    this.probe = admin;
    this.connection = new KafkaConnection(
      options,
      async () => {
        await producer.connect();
      },
      { role: 'producer' },
      async () => {
        if (this.connection?.error) {
          await admin.disconnect();
        }

        await admin.describeCluster();
      },
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.connection?.start();
  }

  async send(topic: string, message: Message): Promise<RecordMetadata[]> {
    if (!this.connection) {
      throw new Error('Kafka producer is disabled');
    }

    if (!this.connection.healthy) {
      throw this.connection.error ?? new KafkaConnectionError('unavailable');
    }

    try {
      return await lastValueFrom(
        this.producer.emit<RecordMetadata[], Message>(topic, message),
      );
    } catch (error) {
      const failure = kafkaConnectionFailure(error);

      if (['unavailable', 'authentication', 'tls'].includes(failure.kind)) {
        this.connection.reportFailure(failure);
      }

      throw failure;
    }
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.connection?.stop();
    await this.connection?.waitForOperation();

    await this.probe?.disconnect();
  }
}
