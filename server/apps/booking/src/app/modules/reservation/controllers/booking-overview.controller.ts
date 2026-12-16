import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { isISO8601 } from 'class-validator';

import {
  BOOKING_OVERVIEW_SERVICE_METHODS,
  BOOKING_OVERVIEW_SERVICE_NAME,
  type BookingOverviewQuery,
} from '@common/interfaces/grpc/booking/v1/booking';

import { requireTourLocale } from '@booking/catalog/catalog.validation';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';

@Controller()
export class BookingOverviewController {
  constructor(private readonly overview: BookingOverviewRepository) {}

  @GrpcMethod(
    BOOKING_OVERVIEW_SERVICE_NAME,
    BOOKING_OVERVIEW_SERVICE_METHODS.GET_BOOKING_OVERVIEW,
  )
  getBookingOverview(query: BookingOverviewQuery) {
    const locale = requireTourLocale(query.locale);

    if (
      !isISO8601(query.from, { strict: true }) ||
      !isISO8601(query.to, { strict: true }) ||
      Date.parse(query.from) >= Date.parse(query.to)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.overview.get({ ...query, locale });
  }

  @GrpcMethod(
    BOOKING_OVERVIEW_SERVICE_NAME,
    BOOKING_OVERVIEW_SERVICE_METHODS.GET_BOOKING_OCCUPANCY,
  )
  getBookingOccupancy(query: BookingOverviewQuery) {
    const locale = requireTourLocale(query.locale);

    if (
      !isISO8601(query.from, { strict: true }) ||
      !isISO8601(query.to, { strict: true }) ||
      Date.parse(query.from) >= Date.parse(query.to)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return this.overview.getOccupancy({ ...query, locale });
  }
}
