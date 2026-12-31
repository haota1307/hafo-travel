import { ConflictException } from '@nestjs/common';

import type { DepartureStatus } from '@common/constants/departure.constants';
import type { Departure } from '@common/interfaces/grpc/booking/v1/booking';

import { isMeetingDateForDeparture } from '@booking/common/meeting-point.validation';

type CurrentDeparture = Pick<
  Departure,
  | 'tourId'
  | 'departureDate'
  | 'operationStatus'
  | 'heldSeats'
  | 'confirmedSeats'
> & { meetingDate: string | null };

type DepartureUpdate = Pick<
  Departure,
  'tourId' | 'departureDate' | 'capacity'
> & {
  status: DepartureStatus;
};

export function canOpenDeparture(operationStatus: string | undefined) {
  return operationStatus === 'preparing' || operationStatus === 'gathering';
}

export function requireDepartureUpdate(
  current: CurrentDeparture,
  values: DepartureUpdate,
) {
  if (values.status === 'open' && !canOpenDeparture(current.operationStatus)) {
    throw new ConflictException('DEPARTURE_ALREADY_DEPARTED');
  }

  const occupiedSeats = current.heldSeats + current.confirmedSeats;

  if (values.capacity < occupiedSeats) {
    throw new ConflictException('DEPARTURE_CAPACITY_EXCEEDED');
  }
  if (
    occupiedSeats > 0 &&
    (current.tourId !== values.tourId ||
      current.departureDate !== values.departureDate)
  ) {
    throw new ConflictException('DEPARTURE_HAS_ACTIVE_BOOKINGS');
  }
  if (
    current.meetingDate &&
    !isMeetingDateForDeparture(current.meetingDate, values.departureDate)
  ) {
    throw new ConflictException('INVALID_DEPARTURE_MEETING_DATE');
  }
}
