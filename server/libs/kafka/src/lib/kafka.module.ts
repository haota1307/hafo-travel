import {
  type DynamicModule,
  Module,
  type ModuleMetadata,
  type Provider,
} from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Kafka, logLevel } from 'kafkajs';

import { KafkaConsumer } from './kafka-consumer';
import { KafkaDeadLetter } from './kafka-dead-letter';
import { KafkaDispatcher } from './kafka-dispatcher';
import { KafkaHandlerRegistry } from './kafka-handler.registry';
import { KafkaHealthService } from './kafka-health.service';
import { KafkaProducer } from './kafka-producer';
import { KafkaReplayService } from './kafka-replay.service';
import {
  KAFKA_OPTIONS,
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
      imports: [DiscoveryModule, ...imports],
      providers: [
        optionsProvider,
        {
          provide: Kafka,
          inject: [KAFKA_OPTIONS],
          useFactory: (options: KafkaModuleOptions) =>
            new Kafka({
              ...options,
              brokers:
                options.enabled === false
                  ? ['localhost:9092']
                  : options.brokers,
              ssl:
                options.enabled !== false && options.ssl
                  ? {
                      ...(typeof options.ssl === 'object' ? options.ssl : {}),
                      rejectUnauthorized: true,
                    }
                  : false,
              sasl:
                options.enabled !== false && options.sasl
                  ? { ...options.sasl }
                  : undefined,
              retry: { retries: 5, ...options.retry },
              logLevel: logLevel.NOTHING,
              logCreator: () => () => undefined,
            }),
        },
        KafkaProducer,
        KafkaConsumer,
        KafkaDeadLetter,
        KafkaHandlerRegistry,
        KafkaDispatcher,
        KafkaHealthService,
        KafkaReplayService,
        KafkaService,
      ],
      exports: [KafkaService, KafkaHealthService, KafkaReplayService],
    };
  }
}
