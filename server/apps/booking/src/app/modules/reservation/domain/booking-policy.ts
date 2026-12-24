import { BadRequestException } from '@nestjs/common';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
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

export function isBookingExpired(
  booking: Pick<Booking, 'status' | 'holdExpiresAt'>,
  now: Date,
) {
  return booking.status === 'pending' && new Date(booking.holdExpiresAt) <= now;
}

export function isBookingEditable(booking: Booking, now: Date) {
  return (
    booking.departureOperationStatus !== 'cancelled' &&
    booking.status !== 'cancelled' &&
    !isBookingExpired(booking, now) &&
    booking.departureDate >= bookingDate(now)
  );
}

export function canCustomerEditDetails(
  booking: Pick<
    Booking,
    'status' | 'departureDate' | 'customerRequest' | 'departureOperationStatus'
  > & {
    holdExpiresAt?: string;
  },
  now: Date,
) {
  return (
    booking.departureOperationStatus !== 'cancelled' &&
    booking.customerRequest?.status !== 'pending' &&
    (booking.status === 'confirmed' ||
      (booking.status === 'pending' &&
        !!booking.holdExpiresAt &&
        new Date(booking.holdExpiresAt) > now)) &&
    booking.departureDate > bookingDate(now)
  );
}

export function canCustomerEditPassengers(
  booking: Parameters<typeof canCustomerEditDetails>[0] & {
    departureOperationStatus: DepartureOperationStatus;
  },
  now: Date,
) {
  return (
    booking.departureOperationStatus === 'preparing' &&
    canCustomerEditDetails(booking, now)
  );
}

function canChooseAfterCancellation(
  booking: Parameters<typeof canCustomerEditPassengers>[0],
) {
  return (
    booking.departureOperationStatus === 'cancelled' &&
    booking.status !== 'cancelled' &&
    booking.customerRequest?.status !== 'pending'
  );
}

export function canCustomerRequestCancellation(
  booking: Parameters<typeof canCustomerEditPassengers>[0] &
    Pick<Booking, 'paidVnd'>,
  now: Date,
) {
  return (
    canChooseAfterCancellation(booking) ||
    (canCustomerEditPassengers(booking, now) &&
      (booking.status === 'confirmed' || booking.paidVnd > 0))
  );
}

export function canCustomerRequestDepartureChange(
  booking: Parameters<typeof canCustomerEditPassengers>[0],
  now: Date,
) {
  return (
    canChooseAfterCancellation(booking) ||
    (booking.status === 'confirmed' && canCustomerEditPassengers(booking, now))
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
