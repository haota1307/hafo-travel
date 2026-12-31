import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { canStartGathering } from '@booking/departure-operations/domain/departure-transition';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';
import { bookingDate } from '@booking/reservation/domain/booking-policy';

export async function startDepartureGathering(
  manager: EntityManager,
  id: string,
  actorUserId: string,
  clock: BookingClock,
  processId?: string,
) {
  const [departure] = await manager.query<
    {
      code: string;
      operationStatus: DepartureOperationStatus;
      meetingDate: string | null;
    }[]
  >(
    `SELECT ${departureCode} AS code, operation_status AS "operationStatus",
       meeting_details->>'date' AS "meetingDate"
       FROM departures AS departure WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }

  const occurredAt = clock.now();

  if (
    !canStartGathering(
      departure.operationStatus,
      departure.meetingDate || null,
      bookingDate(occurredAt),
    )
  ) {
    throw new ConflictException('DEPARTURE_GATHERING_UNAVAILABLE');
  }

  await manager.query(
    `UPDATE departures SET operation_status = 'gathering',
       operation_revision = operation_revision + 1 WHERE id = $1`,
    [id],
  );
  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'gathering_started',
    details: { previous: departure.operationStatus, next: 'gathering' },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.start_gathering',
    { id, code: departure.code },
    [
      {
        name: 'operationStatus',
        before: departure.operationStatus,
        after: 'gathering',
      },
    ],
  );
}
