import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type { DepartureStatus } from '@common/constants/departure.constants';
import type { ConfirmDepartureRequest } from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { saveDepartureAttendance } from '@booking/departure-operations/repositories/departure-attendance-state';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import { readDepartureReadiness } from '@booking/departure-operations/repositories/departure-readiness.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';

export async function confirmDeparture(
  manager: EntityManager,
  {
    id,
    actorUserId,
    manifestRevision,
    confirmedAbsentCount,
  }: ConfirmDepartureRequest & { confirmedAbsentCount: number },
  clock: BookingClock,
  processId?: string,
) {
  const [departure] = await manager.query<
    { code: string; status: DepartureStatus }[]
  >(
    `SELECT ${departureCode} AS code, status FROM departures AS departure
       WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }

  const occurredAt = clock.now();
  const readiness = await readDepartureReadiness(manager, id, occurredAt);

  if (!readiness.ready) {
    throw new ConflictException('DEPARTURE_CONFIRMATION_BLOCKED');
  }
  if (
    readiness.manifestRevision !== manifestRevision ||
    readiness.unmarkedPassengers !== confirmedAbsentCount
  ) {
    throw new ConflictException('DEPARTURE_MANIFEST_CHANGED');
  }

  for (const { bookingId, rows } of readiness.manifest) {
    for (const row of rows) {
      if (row.attendanceStatus === 'unmarked') {
        await saveDepartureAttendance(manager, {
          departureId: id,
          bookingId,
          rowKey: row.key,
          status: 'absent',
          actorUserId,
          occurredAt,
        });
      }
    }
  }

  await manager.query(
    `UPDATE departures SET operation_status = 'departed', status = 'closed',
       operation_revision = operation_revision + 1 WHERE id = $1`,
    [id],
  );
  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'departure_confirmed',
    details: {
      previous: 'gathering',
      next: 'departed',
      previousSaleStatus: departure.status,
      confirmedAbsentCount,
    },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.confirm',
    { id, code: departure.code },
    [
      { name: 'operationStatus', before: 'gathering', after: 'departed' },
      ...(departure.status === 'open'
        ? [{ name: 'status', before: departure.status, after: 'closed' }]
        : []),
      { name: 'confirmedAbsentCount', after: String(confirmedAbsentCount) },
    ],
  );
}
