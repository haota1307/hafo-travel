import { randomUUID } from 'node:crypto';

import type { EntityManager } from 'typeorm';

import type { DepartureAttendanceStatus } from '@common/constants/departure-operation.constants';

export async function invalidateDepartureAttendance(
  manager: EntityManager,
  departureId: string,
  bookingId: string,
  occurredAt: Date,
  retainedRowKeys: string[] = [],
) {
  await manager.query(
    `UPDATE departure_attendance SET invalidated_at = $3
       WHERE departure_id = $1 AND booking_id = $2 AND invalidated_at IS NULL
         AND row_key <> ALL($4::text[])`,
    [departureId, bookingId, occurredAt, retainedRowKeys],
  );
}

export async function saveDepartureAttendance(
  manager: EntityManager,
  {
    departureId,
    bookingId,
    rowKey,
    status,
    actorUserId,
    occurredAt,
  }: {
    departureId: string;
    bookingId: string;
    rowKey: string;
    status: DepartureAttendanceStatus;
    actorUserId: string;
    occurredAt: Date;
  },
) {
  await manager.query(
    `UPDATE departure_attendance SET invalidated_at = $4
       WHERE departure_id = $1 AND booking_id = $2 AND row_key = $3
         AND invalidated_at IS NULL`,
    [departureId, bookingId, rowKey, occurredAt],
  );

  if (status !== 'unmarked') {
    await manager.query(
      `INSERT INTO departure_attendance
        (id, departure_id, booking_id, row_key, status, actor_user_id, occurred_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        randomUUID(),
        departureId,
        bookingId,
        rowKey,
        status,
        actorUserId,
        occurredAt,
      ],
    );
  }
}

export async function readBookingAttendance(
  manager: EntityManager,
  departureId: string,
  bookingId: string,
) {
  return manager.query<{ rowKey: string; status: DepartureAttendanceStatus }[]>(
    `SELECT row_key AS "rowKey", status FROM departure_attendance
       WHERE departure_id = $1 AND booking_id = $2 AND invalidated_at IS NULL`,
    [departureId, bookingId],
  );
}
