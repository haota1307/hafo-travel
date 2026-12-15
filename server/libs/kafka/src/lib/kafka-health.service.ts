import { Inject, Injectable } from '@nestjs/common';

import type { KafkaFailureKind } from './kafka-connection.error';
import type { KafkaConnection } from './kafka-connection';
import { KafkaConsumer } from './kafka-consumer';
import { KafkaProducer } from './kafka-producer';
import { KAFKA_OPTIONS, type KafkaModuleOptions } from './kafka.options';

export type KafkaHealthStatus =
  'disabled' | 'healthy' | 'degraded' | 'unhealthy';

export interface KafkaHealthCheck {
  status: KafkaHealthStatus;
  producer: KafkaHealthStatus;
  consumer: KafkaHealthStatus;
  ready: boolean;
  failures: KafkaFailureKind[];
}

@Injectable()
export class KafkaHealthService {
  constructor(
    @Inject(KAFKA_OPTIONS) private readonly options: KafkaModuleOptions,
    private readonly producer: KafkaProducer,
    private readonly consumer: KafkaConsumer,
  ) {}

  check(): KafkaHealthCheck {
    const producers = this.producer.connection
      ? [this.producer.connection]
      : [];
    const consumers = [...this.consumer.connections.values()];
    const producer = this.connectionStatus(producers);
    const consumer = this.consumer.discovering
      ? 'unhealthy'
      : this.connectionStatus(consumers);
    const active = [producer, consumer].filter((role) => role !== 'disabled');
    const status = this.status(active);
    const ready =
      !this.options.required || status === 'healthy' || status === 'disabled';
    const failures = [
      ...new Set(
        [...producers, ...consumers].flatMap(({ error }) =>
          error ? [error.kind] : [],
        ),
      ),
    ];

    return {
      status: ready ? status : 'unhealthy',
      producer,
      consumer,
      ready,
      failures,
    };
  }

  private connectionStatus(connections: KafkaConnection[]): KafkaHealthStatus {
    return this.status(
      connections.map((connection) =>
        connection.healthy ? 'healthy' : 'unhealthy',
      ),
    );
  }

  private status(
    active: Exclude<KafkaHealthStatus, 'disabled'>[],
  ): KafkaHealthStatus {
    if (active.length === 0) {
      return 'disabled';
    }

    if (active.every((status) => status === 'unhealthy')) {
      return 'unhealthy';
    }

    return active.every((status) => status === 'healthy')
      ? 'healthy'
      : 'degraded';
  }
}
