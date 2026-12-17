import {
  type DynamicModule,
  Controller,
  Module,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import {
  KafkaEvent,
  type KafkaMessageContext,
  KafkaHealthService,
  KafkaService,
} from '@common/kafka';

import { auditDeliveryWorker } from './delivery';
import { PostgresAuditDelivery } from './postgres';
import { auditReceipt } from './topics';

@Controller()
class PostgresAuditWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly worker;

  constructor(
    kafka: KafkaService,
    private readonly delivery: PostgresAuditDelivery,
    private readonly health: KafkaHealthService,
  ) {
    this.worker = auditDeliveryWorker(kafka, delivery);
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
    return this.delivery.accept(receipt, context);
  }
}

@Module({})
export class PostgresAuditModule {
  static forRoot(source: 'booking' | 'payment'): DynamicModule {
    return {
      module: PostgresAuditModule,
      controllers: [PostgresAuditWorker],
      providers: [
        {
          provide: PostgresAuditDelivery,
          inject: [DataSource],
          useFactory: (db: DataSource) => new PostgresAuditDelivery(source, db),
        },
      ],
    };
  }
}
