import { createHash } from 'node:crypto';

import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type {
  DepartureReadiness,
  DepartureReadinessBlocker,
} from '@common/interfaces/grpc/booking/v1/booking';

import { readDepartureManifest } from '@booking/departure-operations/repositories/departure-manifest.repository';
import { bookingDate } from '@booking/reservation/domain/booking-policy';
import { customerRequestExpiresOn } from '@booking/reservation/repositories/booking-customer-request-query';
import { bookingCode } from '@booking/reservation/repositories/booking-query';

export async function readDepartureReadiness(
  manager: EntityManager,
  departureId: string,
  now: Date,
) {
  const [departure] = await manager.query<
    { operationStatus: string; operationRevision: number }[]
  >(
    `SELECT operation_status AS "operationStatus", operation_revision AS "operationRevision"
     FROM departures WHERE id = $1 AND deleted_at IS NULL`,
    [departureId],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }
  if (departure.operationStatus !== 'gathering') {
    throw new ConflictException('DEPARTURE_READINESS_UNAVAILABLE');
  }

  const blockers = await manager.query<DepartureReadinessBlocker[]>(
    `SELECT 'active_hold' AS type, booking.id AS "bookingId",
       ${bookingCode} AS "bookingCode", booking.departure_id AS "sourceDepartureId",
       NULL::uuid AS "proposedDepartureId", NULL::uuid AS "requestId",
       to_char(booking.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "holdExpiresAt",
       NULL::text AS "expiresOn"
     FROM bookings booking
     WHERE booking.departure_id = $1 AND booking.status = 'pending'
       AND booking.hold_expires_at > $2::timestamptz
     UNION ALL
     SELECT CASE
       WHEN request.type = 'cancellation' THEN 'cancellation'
       WHEN booking.departure_id = $1 THEN 'outgoing_change'
       ELSE 'incoming_change'
     END, booking.id, ${bookingCode}, booking.departure_id,
       request.proposed_departure_id, request.id, NULL,
       to_char(${customerRequestExpiresOn}, 'YYYY-MM-DD')
     FROM booking_customer_requests request
     JOIN bookings booking ON booking.id = request.booking_id
     JOIN departures departure ON departure.id = booking.departure_id
     LEFT JOIN departures proposed ON proposed.id = request.proposed_departure_id
     WHERE request.status = 'pending'
       AND (booking.departure_id = $1 OR request.proposed_departure_id = $1)
       AND ${customerRequestExpiresOn} > $3::date
     ORDER BY type, "bookingCode", "requestId"`,
    [departureId, now, bookingDate(now)],
  );
  const manifest = await readDepartureManifest(manager, departureId, now);
  const groups = manifest.map(({ bookingId, rows }) => ({
    bookingId,
    rows: rows.map(
      (row: (typeof rows)[number] & { attendanceStatus?: string }) => ({
        ...row,
        attendanceStatus: row.attendanceStatus ?? 'unmarked',
      }),
    ),
  }));
  const unmarkedPassengers = groups.reduce(
    (count, group) =>
      count +
      group.rows.filter((row) => row.attendanceStatus === 'unmarked').length,
    0,
  );
  const manifestRevision = createHash('sha256')
    .update(JSON.stringify([departureId, departure.operationRevision, groups]))
    .digest('hex');

  const readiness: DepartureReadiness = {
    departureId,
    ready: blockers.length === 0,
    blockers: blockers.map((blocker) => ({
      ...blocker,
      proposedDepartureId: blocker.proposedDepartureId ?? undefined,
      requestId: blocker.requestId ?? undefined,
      holdExpiresAt: blocker.holdExpiresAt ?? undefined,
      expiresOn: blocker.expiresOn ?? undefined,
    })),
    manifestRevision,
    unmarkedPassengers,
  };

  return { ...readiness, manifest };
}
