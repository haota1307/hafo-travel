import { ConflictException } from '@nestjs/common';

import type { DepartureReadiness } from '@common/interfaces/grpc/booking/v1/booking';

export function canStartGathering(
  status: string,
  meetingDate: string | null | undefined,
  today: string,
) {
  return status === 'preparing' && meetingDate != null && meetingDate <= today;
}

export function canCancelDeparture(status: string, hasDeparted: boolean) {
  return !hasDeparted && (status === 'preparing' || status === 'gathering');
}

export function requireDepartureConfirmation(
  readiness: DepartureReadiness,
  manifestRevision: string,
  confirmedAbsentCount: number,
) {
  if (!readiness.ready) {
    throw new ConflictException('DEPARTURE_CONFIRMATION_BLOCKED');
  }
  if (
    readiness.manifestRevision !== manifestRevision ||
    readiness.unmarkedPassengers !== confirmedAbsentCount
  ) {
    throw new ConflictException('DEPARTURE_MANIFEST_CHANGED');
  }
}

export function reopenDepartureStatus(
  currentStatus: string,
  completion: boolean,
) {
  const previous = completion ? 'completed' : 'departed';

  if (currentStatus !== previous) {
    throw new ConflictException('DEPARTURE_REOPEN_UNAVAILABLE');
  }

  return completion ? 'departed' : 'gathering';
}
