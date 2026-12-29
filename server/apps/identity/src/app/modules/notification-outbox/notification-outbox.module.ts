import {
  Injectable,
  Module,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { KafkaHealthService, KafkaService } from '@common/kafka';
import { notificationDeliveryWorker } from '@common/notification-delivery/delivery';
import { NotificationOutboxDestination } from '@common/schemas/notification-outbox.schema';
import { NotificationOutboxRepository } from '@identity/notification-outbox/repositories/notification-outbox.repository';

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
  imports: [MongooseModule.forFeature([NotificationOutboxDestination])],
  providers: [NotificationOutboxRepository],
  exports: [NotificationOutboxRepository],
})
export class NotificationOutboxModule {}
