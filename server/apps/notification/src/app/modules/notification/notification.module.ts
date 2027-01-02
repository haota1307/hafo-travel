import { ClientsModule } from '@nestjs/microservices';
import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { InboxDatabase } from '@notification/repositories/inbox-database';
import { EmailConsumer } from '@notification/consumers/email.consumer';
import { Module } from '@nestjs/common';

import { NotificationService } from '@notification/services/notification.service';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
    ]),
  ],
  controllers: [EmailConsumer],
  providers: [NotificationService, InboxDatabase],
})
export class NotificationModule {}
