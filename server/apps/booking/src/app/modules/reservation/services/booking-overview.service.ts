import { BadRequestException, Injectable } from '@nestjs/common';
import { isISO8601 } from 'class-validator';

import type { BookingOverviewQuery } from '@common/interfaces/grpc/booking/v1/booking';

import { requireTourLocale } from '@booking/common/booking.validation';
import { BookingOverviewRepository } from '@booking/reservation/repositories/booking-overview.repository';

@Injectable()
export class BookingOverviewService {
  constructor(private readonly overview: BookingOverviewRepository) {}

  get(query: BookingOverviewQuery) {
    return this.overview.get(this.validate(query));
  }

  getOccupancy(query: BookingOverviewQuery) {
    return this.overview.getOccupancy(this.validate(query));
  }

  private validate(query: BookingOverviewQuery) {
    const locale = requireTourLocale(query.locale);

    if (
      !isISO8601(query.from, { strict: true }) ||
      !isISO8601(query.to, { strict: true }) ||
      Date.parse(query.from) >= Date.parse(query.to)
    ) {
      throw new BadRequestException('BOOKING_INVALID_INPUT');
    }

    return { ...query, locale };
  }
}
