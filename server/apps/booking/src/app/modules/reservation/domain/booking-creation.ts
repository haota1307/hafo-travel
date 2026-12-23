import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import type {
  BookingDeparture,
  CreateBookingRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { BookingSnapshot } from '@common/entities/booking.entity';

import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingDate,
  bookingHoldCutoff,
  bookingTotal,
} from '@booking/reservation/domain/booking-policy';

export function createBookingData(
  departure:
    (BookingDeparture & { status: string; tourDeleted: boolean }) | undefined,
  request: CreateBookingRequest,
  now: Date,
) {
  const today = bookingDate(now);

  if (
    !departure ||
    departure.tourDeleted ||
    departure.status !== 'open' ||
    departure.departureDate < today
  ) {
    throw new BadRequestException('BOOKING_DEPARTURE_UNAVAILABLE');
  }

  const sameDay = departure.departureDate === today;

  if (sameDay && !request.canConfirm) {
    throw new ForbiddenException('BOOKING_CONFIRM_FORBIDDEN');
  }

  const { adultCount, childCount, infantCount } = request;
  const count = adultCount + childCount + infantCount;
  const passengers = validateBookingPassengers(request.passengers ?? [], {
    ...departure,
    adultCount,
    childCount,
    infantCount,
  });

  if (count > departure.remainingSeats) {
    throw new ConflictException('BOOKING_CAPACITY_EXCEEDED');
  }
  if (
    (childCount > 0 && departure.childPriceVnd === undefined) ||
    (infantCount > 0 && departure.infantPriceVnd === undefined)
  ) {
    throw new BadRequestException('BOOKING_PRICE_UNAVAILABLE');
  }

  const totalVnd = bookingTotal(
    {
      ...request,
      adultPriceVnd: departure.priceVnd,
      childPriceVnd: departure.childPriceVnd,
      infantPriceVnd: departure.infantPriceVnd,
    },
    'BOOKING_INVALID_INPUT',
  );
  const confirmed = sameDay && totalVnd > 0;
  const needsHold = !sameDay && totalVnd > 0;
  const cutoff = bookingHoldCutoff(departure.departureDate);
  const hold = !needsHold
    ? now
    : request.holdExpiresAt
      ? new Date(request.holdExpiresAt)
      : new Date(Math.min(now.getTime() + 86_400_000, cutoff.getTime()));

  if (
    needsHold &&
    (!Number.isFinite(hold.getTime()) || hold <= now || hold > cutoff)
  ) {
    throw new BadRequestException('BOOKING_HOLD_INVALID');
  }

  const data: BookingSnapshot = {
    discountVnd: request.discountVnd ?? 0,
    surchargeVnd: request.surchargeVnd ?? 0,
    discountReason: request.discountReason ?? '',
    surchargeReason: request.surchargeReason ?? '',
    passengers: passengers.map((passenger) => ({
      ...passenger,
      id: randomUUID(),
    })),
    inquiryId: request.inquiryId,
    customerUserId: request.customerUserId,
    customerLocale: request.customerUserId
      ? request.locale === 'en'
        ? 'en'
        : 'vi'
      : undefined,
    name: request.name,
    email: request.email,
    phoneNumber: request.phoneNumber,
    adultPriceVnd: departure.priceVnd,
    childPriceVnd: departure.childPriceVnd,
    infantPriceVnd: departure.infantPriceVnd,
    totalVnd,
    guestAgeRules: departure.guestAgeRules,
    note: request.note ?? '',
    ...(confirmed
      ? {
          confirmedBy: request.actorUserId,
          confirmedAt: now.toISOString(),
          confirmationNote: request.note ?? '',
        }
      : {}),
  };

  return {
    data,
    holdExpiresAt: hold.toISOString(),
    status: confirmed ? 'confirmed' : 'pending',
  };
}
