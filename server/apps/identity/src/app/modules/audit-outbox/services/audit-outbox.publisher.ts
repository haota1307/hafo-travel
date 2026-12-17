import {
  Injectable,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { KafkaHealthService, KafkaService } from '@common/kafka';
import { auditDeliveryWorker } from '@common/audit-delivery/delivery';

import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';

@Injectable()
export class AuditOutboxPublisher
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker;

  constructor(
    kafka: KafkaService,
    private readonly repository: AuditOutboxRepository,
    private readonly health?: KafkaHealthService,
  ) {
    this.worker = auditDeliveryWorker(kafka, repository);
  }

  async onModuleInit() {
    await this.repository.initialize();
  }

  onApplicationBootstrap() {
    if (this.health?.check().producer !== 'disabled') {
      this.worker.start();
    }
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  runDue() {
    return this.worker.runDue();
  }
}
