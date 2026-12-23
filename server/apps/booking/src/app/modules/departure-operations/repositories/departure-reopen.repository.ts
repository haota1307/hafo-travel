import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';

export async function reopenDeparture(
  manager: EntityManager,
  id: string,
  actorUserId: string,
  reason: string,
  clock: BookingClock,
  processId?: string,
) {
  const [departure] = await manager.query<
    { code: string; operationStatus: string }[]
  >(
    `SELECT ${departureCode} AS code, operation_status AS "operationStatus"
       FROM departures AS departure WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }
  if (departure.operationStatus !== 'departed') {
    throw new ConflictException('DEPARTURE_REOPEN_UNAVAILABLE');
  }

  const occurredAt = clock.now();

  await manager.query(
    `UPDATE departures SET operation_status = 'gathering',
       operation_revision = operation_revision + 1 WHERE id = $1`,
    [id],
  );
  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'departure_reopened',
    details: { previous: 'departed', next: 'gathering', reason },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.reopen',
    { id, code: departure.code },
    [
      { name: 'operationStatus', before: 'departed', after: 'gathering' },
      { name: 'reopenReason' },
    ],
  );
}
