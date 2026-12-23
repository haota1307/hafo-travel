import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type { DepartureAttendanceStatus } from '@common/constants/departure-operation.constants';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { departureCode } from '@booking/departure/repositories/departure.expression';

import { saveDepartureAttendance } from './departure-attendance-state';
import { readDepartureManifest } from './departure-manifest.repository';
import { appendDepartureOperationHistory } from './departure-operation-history.repository';

export async function updateDepartureAttendance(
  manager: EntityManager,
  {
    id,
    bookingId,
    rowKey,
    status,
    actorUserId,
  }: {
    id: string;
    bookingId: string;
    rowKey?: string;
    status: DepartureAttendanceStatus;
    actorUserId: string;
  },
  clock: BookingClock,
  processId?: string,
) {
  const [departure] = await manager.query<{ code: string; status: string }[]>(
    `SELECT ${departureCode} AS code, operation_status AS status
       FROM departures AS departure WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }

  if (departure.status !== 'gathering') {
    throw new ConflictException('DEPARTURE_ATTENDANCE_UNAVAILABLE');
  }

  const occurredAt = clock.now();
  const groups = await readDepartureManifest(
    manager,
    id,
    occurredAt,
    bookingId,
  );
  const [group] = groups;
  const rows = group?.rows.filter(
    (row) => rowKey === undefined || row.key === rowKey,
  );

  if (!rows?.length) {
    throw new ConflictException('DEPARTURE_ATTENDANCE_UNAVAILABLE');
  }

  const eligibleRows = rows.filter(
    (row) => status !== 'present' || row.passengerId,
  );

  if (!eligibleRows.length) {
    throw new ConflictException('DEPARTURE_ATTENDANCE_NAME_REQUIRED');
  }

  const changes = eligibleRows
    .filter((row) => row.attendanceStatus !== status)
    .map((row) => ({
      rowKey: row.key,
      passengerName: row.name,
      ageGroup: row.ageGroup,
      before: row.attendanceStatus,
      after: status,
    }));

  if (!changes.length) {
    return;
  }

  for (const change of changes) {
    await saveDepartureAttendance(manager, {
      departureId: id,
      bookingId,
      rowKey: change.rowKey,
      status,
      actorUserId,
      occurredAt,
    });
    await recordBookingAudit(
      manager,
      staffBookingAudit(actorUserId, occurredAt, processId),
      'departure.attendance',
      { id, code: departure.code },
      [
        { name: 'attendanceRow', after: change.rowKey },
        { name: 'attendanceStatus', before: change.before, after: status },
      ],
    );
  }

  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'attendance_updated',
    details: { bookingId, bookingCode: group.bookingCode, changes },
  });
}
