import { BadRequestException, ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type {
  Booking,
  BookingPassenger,
  DeparturePassengerMutation,
} from '@common/interfaces/grpc/booking/v1/booking';

import { appendDepartureOperationHistory } from './departure-operation-history.repository';

export function prepareDeparturePassengerMutation(
  { action, passengerId, passenger }: DeparturePassengerMutation,
  current: Booking,
) {
  if (
    !['add', 'edit', 'replace', 'remove'].includes(action) ||
    (action === 'add') === Boolean(passengerId) ||
    (action === 'remove') === Boolean(passenger)
  ) {
    throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
  }

  const passengers = [...current.passengers];
  const position =
    action === 'add'
      ? passengers.length
      : passengers.findIndex(({ id }) => id === passengerId);

  if (position < 0) {
    throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
  }

  if (!passenger) {
    passengers.splice(position, 1);
  } else {
    passengers[position] = {
      ...passenger,
      id: action === 'edit' ? passengerId : undefined,
    };
  }

  return { passengers, position };
}

const historyActions: Record<string, string> = {
  add: 'passenger_added',
  edit: 'passenger_edited',
  replace: 'passenger_replaced',
  remove: 'passenger_removed',
};

function passengerIdentity(passenger: BookingPassenger | undefined) {
  if (!passenger) {
    return null;
  }

  return {
    id: passenger.id,
    name: passenger.name,
    ageGroup: passenger.ageGroup,
  };
}

export function recordDeparturePassengerMutation(
  manager: EntityManager,
  action: string,
  position: number,
  actorUserId: string,
  now: Date,
  current: Booking,
  saved: Booking,
) {
  return appendDepartureOperationHistory(manager, {
    departureId: current.departureId,
    action: historyActions[action],
    actorUserId,
    occurredAt: now,
    details: {
      bookingId: saved.id,
      bookingCode: saved.code,
      before: passengerIdentity(current.passengers[position]),
      after: passengerIdentity(
        action === 'remove' ? undefined : saved.passengers[position],
      ),
    },
  });
}
