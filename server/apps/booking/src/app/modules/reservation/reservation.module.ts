import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  BookingEntity,
  BookingHistoryEntity,
} from '@common/entities/booking.entity';

import { ReservationController } from '@booking/reservation/controllers/reservation.controller';
import { BookingOverviewController } from '@booking/reservation/controllers/booking-overview.controller';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';
import {
  BookingClock,
  ReservationRepository,
} from '@booking/reservation/repositories/reservation.repository';
import { ReservationService } from '@booking/reservation/services/reservation.service';
import { BookingHoldExpiryService } from '@booking/reservation/services/booking-hold-expiry.service';

@Module({
  imports: [TypeOrmModule.forFeature([BookingEntity, BookingHistoryEntity])],
  controllers: [ReservationController, BookingOverviewController],
  providers: [
    BookingClock,
    ReservationRepository,
    ReservationService,
    BookingHoldExpiryService,
    BookingOverviewRepository,
  ],
})
export class ReservationModule {}
