import {
  Catch,
  Controller,
  Module,
  type RpcExceptionFilter,
  UseFilters,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  Ctx,
  EventPattern,
  KafkaContext,
  KafkaParser,
  Payload,
  ServerKafka,
  Transport,
} from '@nestjs/microservices';
import { throwError } from 'rxjs';

import type { KafkaHandlerRegistration } from './kafka-handler.registry';
import { kafkaReplayTopic } from './kafka-replay-record';
import { kafkaClientConfig, type KafkaModuleOptions } from './kafka.options';

export type KafkaGroupConsumer = ReturnType<KafkaContext['getConsumer']>;

class BinaryKafkaParser extends KafkaParser {
  override decode(value: Buffer): Buffer {
    return value;
  }
}

@Catch()
class KafkaDeliveryFilter implements RpcExceptionFilter {
  catch(error: unknown) {
    return throwError(() => error);
  }
}

export class KafkaGroupServer extends ServerKafka {
  constructor(
    options: KafkaModuleOptions,
    groupId: string,
    private readonly bind: (
      consumer: KafkaGroupConsumer,
      start: () => Promise<void>,
    ) => Promise<void>,
  ) {
    super({
      client: kafkaClientConfig(options),
      postfixId: '',
      consumer: {
        groupId,
        allowAutoTopicCreation: false,
        maxWaitTimeInMs: 250,
        retry: {
          ...options.retry,
          ...(options.startPosition === 'LATEST' ? { retries: 0 } : {}),
          restartOnFailure: async () => false,
        },
      },
      producer: { allowAutoTopicCreation: false },
      subscribe: {
        fromBeginning:
          options.startPosition !== 'LATEST' || options.consumeReplay === true,
      },
      run: { autoCommit: false, partitionsConsumedConcurrently: 4 },
    });

    this.parser = new BinaryKafkaParser({ keepBinary: true });
  }

  override bindEvents(consumer: KafkaGroupConsumer): Promise<void> {
    return this.bind(consumer, () => super.bindEvents(consumer));
  }

  createMicroservice(
    handlers: Iterable<KafkaHandlerRegistration>,
    consumeReplay: boolean,
    receive: (
      handler: KafkaHandlerRegistration,
      value: Buffer | null,
      context: KafkaContext,
    ) => Promise<void>,
  ) {
    const controllers = Array.from(handlers, (handler) => {
      const { topic, groupId } = handler;
      const topics = consumeReplay
        ? [topic, kafkaReplayTopic(topic, groupId)]
        : [topic];

      @Controller()
      @UseFilters(KafkaDeliveryFilter)
      class KafkaGroupController {
        @EventPattern(topics, Transport.KAFKA)
        onMessage(
          @Payload() value: Buffer | null,
          @Ctx() context: KafkaContext,
        ) {
          return receive(handler, value, context);
        }
      }

      return KafkaGroupController;
    });

    @Module({ controllers })
    class KafkaGroupModule {}

    return NestFactory.createMicroservice(KafkaGroupModule, {
      strategy: this,
      abortOnError: false,
    });
  }
}
