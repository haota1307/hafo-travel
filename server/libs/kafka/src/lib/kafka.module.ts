import {
  type DynamicModule,
  Module,
  type ModuleMetadata,
  type Provider,
} from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { ClientsModule } from '@nestjs/microservices';
import { Kafka } from 'kafkajs';

import { KafkaConsumer } from './kafka-consumer';
import { KafkaDeadLetter } from './kafka-dead-letter';
import { KafkaHandlerRegistry } from './kafka-handler.registry';
import { KafkaHealthService } from './kafka-health.service';
import { KafkaProducer } from './kafka-producer';
import {
  KAFKA_DEAD_LETTER_PRODUCER,
  KAFKA_PRODUCER,
  kafkaProducerClient,
} from './kafka-producer-options';
import { KafkaReplayService } from './kafka-replay.service';
import {
  KAFKA_OPTIONS,
  kafkaClientConfig,
  type KafkaModuleOptions,
  type KafkaModuleAsyncOptions,
  validateKafkaOptions,
} from './kafka.options';
import { KafkaService } from './kafka.service';

@Module({})
export class KafkaModule {
  static forRoot(options: KafkaModuleOptions): DynamicModule {
    return this.register({
      provide: KAFKA_OPTIONS,
      useFactory: () => validateKafkaOptions(options),
    });
  }

  static forRootAsync(options: KafkaModuleAsyncOptions): DynamicModule {
    return this.register(
      {
        provide: KAFKA_OPTIONS,
        inject: options.inject ?? [],
        useFactory: async (...args: unknown[]) =>
          validateKafkaOptions(await options.useFactory(...args)),
      },
      options.imports,
    );
  }

  private static register(
    optionsProvider: Provider,
    imports: ModuleMetadata['imports'] = [],
  ): DynamicModule {
    return {
      module: KafkaModule,
      global: true,
      imports: [
        DiscoveryModule,
        ClientsModule.registerAsync([
          {
            name: KAFKA_PRODUCER,
            imports,
            extraProviders: [optionsProvider],
            inject: [KAFKA_OPTIONS],
            useFactory: (options: KafkaModuleOptions) =>
              kafkaProducerClient(options),
          },
          {
            name: KAFKA_DEAD_LETTER_PRODUCER,
            inject: [KAFKA_OPTIONS],
            useFactory: (options: KafkaModuleOptions) =>
              kafkaProducerClient(options, 'dead-letter'),
          },
        ]),
      ],
      providers: [
        {
          provide: Kafka,
          inject: [KAFKA_OPTIONS],
          useFactory: (options: KafkaModuleOptions) =>
            new Kafka(kafkaClientConfig(options)),
        },
        KafkaProducer,
        KafkaConsumer,
        KafkaDeadLetter,
        KafkaHandlerRegistry,
        KafkaHealthService,
        KafkaReplayService,
        KafkaService,
      ],
      exports: [KafkaService, KafkaHealthService, KafkaReplayService],
    };
  }
}
