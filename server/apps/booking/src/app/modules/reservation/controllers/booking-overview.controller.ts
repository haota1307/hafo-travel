import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  BOOKING_OVERVIEW_SERVICE_METHODS,
  BOOKING_OVERVIEW_SERVICE_NAME,
  type BookingOverviewQuery,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingOverviewService } from '@booking/reservation/services/booking-overview.service';

@Controller()
export class BookingOverviewController {
  constructor(private readonly overview: BookingOverviewService) {}

  @GrpcMethod(
    BOOKING_OVERVIEW_SERVICE_NAME,
    BOOKING_OVERVIEW_SERVICE_METHODS.GET_BOOKING_OVERVIEW,
  )
  getBookingOverview(query: BookingOverviewQuery) {
    return this.overview.get(query);
  }

  @GrpcMethod(
    BOOKING_OVERVIEW_SERVICE_NAME,
    BOOKING_OVERVIEW_SERVICE_METHODS.GET_BOOKING_OCCUPANCY,
  )
  getBookingOccupancy(query: BookingOverviewQuery) {
    return this.overview.getOccupancy(query);
  }
}
