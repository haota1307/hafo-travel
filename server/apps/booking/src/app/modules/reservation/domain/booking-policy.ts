import { BadRequestException } from '@nestjs/common';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
import type {
  Booking,
  CreateBookingRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

const maxSignedInteger = 0x7fffffff;
const staffHoldDurationMs = 24 * 60 * 60_000;
const checkoutHoldDurationMs = 30 * 60_000;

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

export function defaultBookingHold(
  now: Date,
  cutoff: Date,
  source: 'staff' | 'checkout',
) {
  const duration =
    source === 'checkout' ? checkoutHoldDurationMs : staffHoldDurationMs;

  return new Date(Math.min(now.getTime() + duration, cutoff.getTime()));
}

export function requireBookingHold(hold: Date, after: Date, cutoff: Date) {
  if (!Number.isFinite(hold.getTime()) || hold <= after || hold > cutoff) {
    throw new BadRequestException('BOOKING_HOLD_INVALID');
  }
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

export function validBookingCounts({
  adultCount,
  childCount,
  infantCount,
}: Pick<CreateBookingRequest, 'adultCount' | 'childCount' | 'infantCount'>) {
  return (
    adultCount >= 1 &&
    [adultCount, childCount, infantCount].every(
      (value) =>
        Number.isInteger(value) && value >= 0 && value <= maxSignedInteger,
    )
  );
}

export function requirePriceAdjustments(
  request: Pick<
    CreateBookingRequest,
    'discountVnd' | 'surchargeVnd' | 'discountReason' | 'surchargeReason'
  >,
) {
  const discountVnd = request.discountVnd ?? 0;
  const surchargeVnd = request.surchargeVnd ?? 0;
  const discountReason = request.discountReason?.trim() ?? '';
  const surchargeReason = request.surchargeReason?.trim() ?? '';

  if (
    !Number.isSafeInteger(discountVnd) ||
    discountVnd < 0 ||
    !Number.isSafeInteger(surchargeVnd) ||
    surchargeVnd < 0 ||
    discountReason.length > 5000 ||
    surchargeReason.length > 5000 ||
    (discountVnd > 0 && !discountReason) ||
    (surchargeVnd > 0 && !surchargeReason)
  ) {
    throw new BadRequestException('BOOKING_ADJUSTMENT_INVALID');
  }

  return { discountVnd, surchargeVnd, discountReason, surchargeReason };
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
