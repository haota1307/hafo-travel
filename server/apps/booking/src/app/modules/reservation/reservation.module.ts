import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  BookingEntity,
  BookingHistoryEntity,
} from '@common/entities/booking.entity';

import { BookingClock } from '@booking/common/booking-clock';
import { BookingOverviewController } from '@booking/reservation/controllers/booking-overview.controller';
import { ReservationController } from '@booking/reservation/controllers/reservation.controller';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import { BookingHoldExpiryService } from '@booking/reservation/services/booking-hold-expiry.service';
import { BookingOverviewService } from '@booking/reservation/services/booking-overview.service';
import { ReservationService } from '@booking/reservation/services/reservation.service';

@Module({
  imports: [TypeOrmModule.forFeature([BookingEntity, BookingHistoryEntity])],
  controllers: [ReservationController, BookingOverviewController],
  providers: [
    BookingClock,
    BookingExpiryRepository,
    ReservationReadRepository,
    ReservationRepository,
    ReservationService,
    BookingHoldExpiryService,
    BookingOverviewRepository,
    BookingOverviewService,
  ],
})
export class ReservationModule {}
