import { InboxService } from '@notification/services/inbox.service';
import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';
import { NotificationPublisher } from '@notification/services/notification-publisher';
import { StaffRecipients } from '@notification/services/staff-recipients';
import {
  NotificationClock,
  NotificationRetention,
} from '@notification/services/notification-retention';
import { InboxConsumer } from '@notification/consumers/inbox.consumer';
import { InboxController } from '@notification/controllers/inbox.controller';
import { InboxDatabase } from '@notification/repositories/inbox-database';
import { InboxRepository } from '@notification/repositories/inbox.repository';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
    ]),
  ],
  controllers: [InboxController, InboxConsumer],
  providers: [
    NotificationPublisher,
    StaffRecipients,
    InboxDatabase,
    InboxRepository,
    InboxService,
    NotificationClock,
    NotificationRetention,
  ],
})
export class InboxModule {}
