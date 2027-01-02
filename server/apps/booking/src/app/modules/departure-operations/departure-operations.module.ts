import { EmailSourceController } from '@booking/departure-operations/controllers/email-source.controller';
import { DepartureTaskRemindersService } from '@booking/departure-operations/services/departure-task-reminders.service';
import { ReservationModule } from '@booking/reservation/reservation.module';
import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { DepartureNotificationsRpcController } from '@booking/departure-operations/controllers/departure-notifications.controller';
import { DepartureNotificationsRepository } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';
import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { DepartureNotificationsService } from '@booking/departure-operations/services/departure-notifications.service';

import { BookingClock } from '@booking/common/booking-clock';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

@Module({
  imports: [
    ReservationModule,
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE)]),
  ],
  controllers: [
    EmailSourceController,
    DepartureOperationsRpcController,
    DepartureNotificationsRpcController,
    DepartureReadinessRpcController,
  ],
  providers: [
    DepartureTaskRemindersService,
    BookingClock,
    DepartureOperationsRepository,
    DepartureOperatorRepository,
    DepartureOperationsService,
    DepartureNotificationsRepository,
    DepartureNotificationPolicy,
    DepartureNotificationsService,
    DepartureNotificationsPublisher,
  ],
})
export class DepartureOperationsModule {}
