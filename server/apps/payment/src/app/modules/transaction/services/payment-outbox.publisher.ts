import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { KafkaHealthService, KafkaService } from '@common/kafka';
import { OutboxWorker } from '@common/utils/outbox-worker.util';

import {
  PaymentOutboxRepository,
  type PaymentEventEntry,
} from '@payment/transaction/repositories/payment-outbox.repository';

@Injectable()
export class PaymentOutboxPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker = new OutboxWorker<PaymentEventEntry, void>({
    name: 'payment',
    logger: new Logger(PaymentOutboxPublisher.name),
    claim: (now, lease) => this.repository.claim(now, lease),
    deliver: ({ id, topic, key, payload, processId }) =>
      this.kafka.publish(topic, payload, { messageId: id, key, processId }),
    complete: (entry) => this.repository.complete(entry),
    fail: (entry, failure) => this.repository.fail(entry, failure),
    classifyError: (error) => ({
      code: error instanceof Error ? error.name : 'publish_failed',
    }),
    warnAtAttempt: 10,
  });

  constructor(
    private readonly repository: PaymentOutboxRepository,
    private readonly kafka: KafkaService,
    private readonly health: KafkaHealthService,
  ) {}

  onApplicationBootstrap() {
    if (this.health.check().producer !== 'disabled') {
      this.worker.start();
    }
  }

  onModuleDestroy() {
    return this.worker.stop();
  }
}
