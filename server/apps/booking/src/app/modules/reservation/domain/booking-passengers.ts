import { BadRequestException } from '@nestjs/common';
import { isISO8601 } from 'class-validator';

import type {
  Booking,
  BookingPassenger,
} from '@common/interfaces/grpc/booking/v1/booking';

export function validateBookingPassengers<T extends BookingPassenger>(
  passengers: T[],
  booking: Pick<
    Booking,
    | 'adultCount'
    | 'childCount'
    | 'infantCount'
    | 'departureDate'
    | 'guestAgeRules'
  >,
) {
  if (!Array.isArray(passengers)) {
    throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
  }

  const remaining: Record<string, number> = {
    adult: booking.adultCount,
    child: booking.childCount,
    infant: booking.infantCount,
  };

  return passengers.map((passenger) => {
    const name = passenger.name?.trim();
    const phoneNumber = passenger.phoneNumber?.trim();
    const note = passenger.note?.trim();

    if (
      !name ||
      name.length > 200 ||
      !['adult', 'child', 'infant'].includes(passenger.ageGroup) ||
      --remaining[passenger.ageGroup] < 0 ||
      (passenger.gender !== undefined &&
        !['male', 'female', 'other'].includes(passenger.gender)) ||
      (phoneNumber?.length ?? 0) > 40 ||
      (note?.length ?? 0) > 5000
    ) {
      throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
    }

    if (passenger.dateOfBirth !== undefined) {
      const birth = passenger.dateOfBirth;

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(birth) ||
        !isISO8601(birth, { strict: true }) ||
        birth > booking.departureDate
      ) {
        throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
      }

      const age =
        Number(booking.departureDate.slice(0, 4)) -
        Number(birth.slice(0, 4)) -
        (booking.departureDate.slice(5) < birth.slice(5) ? 1 : 0);
      const ageGroup =
        age < (booking.guestAgeRules?.childMinAge ?? 2)
          ? 'infant'
          : age < (booking.guestAgeRules?.adultMinAge ?? 12)
            ? 'child'
            : 'adult';

      if (ageGroup !== passenger.ageGroup) {
        throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
      }
    }

    return { ...passenger, name, phoneNumber, note };
  });
}
