import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { NotificationsController } from '@bff/notification/controllers/notifications.controller';
import { RedisModule } from '@common/configuration/redis.config';
import { NotificationEventsController } from '@bff/notification/controllers/notification-events.controller';
import { NotificationEventsService } from '@bff/notification/services/notification-events.service';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.NOTIFICATION_SERVICE),
    ]),
  ],
  controllers: [NotificationsController, NotificationEventsController],
  providers: [NotificationEventsService],
})
export class NotificationModule {}
