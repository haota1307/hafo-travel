import { BadRequestException } from '@nestjs/common';

import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

type BookingPrice = Pick<
  Booking,
  | 'adultCount'
  | 'childCount'
  | 'infantCount'
  | 'adultPriceVnd'
  | 'childPriceVnd'
  | 'infantPriceVnd'
  | 'discountVnd'
  | 'surchargeVnd'
>;

export function bookingDate(now: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function bookingHoldCutoff(departureDate: string) {
  return new Date(
    new Date(`${departureDate}T00:00:00+07:00`).getTime() - 60_000,
  );
}

export function isBookingExpired(booking: Booking, now: Date) {
  return booking.status === 'pending' && new Date(booking.holdExpiresAt) <= now;
}

export function isBookingEditable(booking: Booking, now: Date) {
  return (
    booking.status !== 'cancelled' &&
    !isBookingExpired(booking, now) &&
    booking.departureDate >= bookingDate(now)
  );
}

export function bookingTotal(
  price: BookingPrice,
  error = 'BOOKING_ADJUSTMENT_INVALID',
) {
  const total =
    price.adultCount * price.adultPriceVnd +
    price.childCount * (price.childPriceVnd ?? 0) +
    price.infantCount * (price.infantPriceVnd ?? 0) -
    (price.discountVnd ?? 0) +
    (price.surchargeVnd ?? 0);

  if (!Number.isSafeInteger(total) || total < 0) {
    throw new BadRequestException(error);
  }

  return total;
}
