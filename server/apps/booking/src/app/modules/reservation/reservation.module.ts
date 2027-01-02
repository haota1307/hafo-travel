import { PaymentAdjustmentService } from '@booking/reservation/services/payment-adjustment.service';
import { SagaOrchestrationService } from '@common/saga-orchestration';
import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  BookingEntity,
  BookingHistoryEntity,
} from '@common/entities/booking.entity';

import { GrpcProvider, GRPC_SERVICES } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';

import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import {
  BookingSagaOptions,
  bookingSagaProviders,
} from '@booking/reservation/sagas/booking-saga.providers';
import { BookingClock } from '@booking/common/booking-clock';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { PaymentConsumer } from '@booking/reservation/consumers/payment.consumer';
import { BookingEmailOutboxRepository } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { BookingEmailPublisher } from '@booking/reservation/services/booking-email.publisher';
import { BookingReceiptService } from '@booking/reservation/services/booking-receipt.service';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';
import { BookingOverviewController } from '@booking/reservation/controllers/booking-overview.controller';
import { ReservationController } from '@booking/reservation/controllers/reservation.controller';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import { BookingHoldExpiryService } from '@booking/reservation/services/booking-hold-expiry.service';
import { BookingOverviewService } from '@booking/reservation/services/booking-overview.service';
import { BookingRefundService } from '@booking/reservation/services/booking-refund.service';
import { BookingChangeService } from '@booking/reservation/services/booking-change.service';
import { BookingPaymentSyncService } from '@booking/reservation/services/booking-payment-sync.service';
import { TourReviewService } from '@booking/reservation/services/tour-review.service';
import { BookingHoldService } from '@booking/reservation/services/booking-hold.service';
import { ReservationService } from '@booking/reservation/services/reservation.service';
import { SagaInterventionService } from '@booking/reservation/services/saga-intervention.service';

@Module({
  imports: [
    RedisModule,
    TypeOrmModule.forFeature([BookingEntity, BookingHistoryEntity]),
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE),
      GrpcProvider(GRPC_SERVICES.PAYMENT_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [
    ReservationController,
    BookingOverviewController,
    BookingPaymentController,
    PaymentConsumer,
  ],
  exports: [
    BookingEmailPublisher,
    SagaOrchestrationService,
    BookingSagaOptions,
  ],
  providers: [
    ...bookingSagaProviders,
    BookingEmailOutboxRepository,
    BookingEmailPublisher,
    BookingPaymentRepository,
    BookingReceiptService,
    BookingRefundService,
    BookingPaymentService,
    BookingPaymentUpdatesService,
    BookingClock,
    BookingExpiryRepository,
    ReservationReadRepository,
    ReservationRepository,
    ReservationService,
    BookingHoldService,
    BookingChangeService,
    BookingPaymentSyncService,
    PaymentAdjustmentService,
    TourReviewService,
    SagaInterventionService,
    TourMediaService,
    BookingHoldExpiryService,
    BookingOverviewRepository,
    BookingOverviewService,
  ],
})
export class ReservationModule {}
