import {
  Controller,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { auditDeliveryWorker } from '@common/audit-delivery/delivery';
import { MongoAuditDelivery } from '@common/audit-delivery/mongo';
import { auditReceipt } from '@common/audit-delivery/topics';
import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import {
  KafkaEvent,
  type KafkaMessageContext,
  KafkaHealthService,
  KafkaService,
} from '@common/kafka';

@Controller()
export class MediaAuditWorker
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker;

  constructor(
    kafka: KafkaService,
    private readonly delivery: MongoAuditDelivery,
    private readonly health: KafkaHealthService,
  ) {
    this.worker = auditDeliveryWorker(kafka, delivery);
  }

  onModuleInit() {
    return this.delivery.initialize();
  }

  onApplicationBootstrap() {
    if (this.health.check().producer !== 'disabled') {
      this.worker.start();
    }
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  @KafkaEvent(auditReceipt)
  receive(receipt: AuditReceiptDto, context: KafkaMessageContext) {
    return this.delivery.accept('media', receipt, context);
  }
}
