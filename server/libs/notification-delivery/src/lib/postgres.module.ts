import {
  Injectable,
  Module,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { KafkaHealthService, KafkaService } from '@common/kafka';

import { notificationDeliveryWorker } from './delivery';
import { NotificationOutboxRepository } from './postgres';

@Injectable()
export class NotificationOutboxPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker;

  constructor(
    repository: NotificationOutboxRepository,
    kafka: KafkaService,
    private readonly health: KafkaHealthService,
  ) {
    this.worker = notificationDeliveryWorker(kafka, repository);
  }

  onApplicationBootstrap() {
    if (this.health.check().producer !== 'disabled') {
      this.worker.start();
    }
  }

  onModuleDestroy() {
    return this.worker.stop();
  }
}

@Module({
  providers: [NotificationOutboxPublisher, NotificationOutboxRepository],
})
export class NotificationOutboxModule {}
