import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { isDeepStrictEqual } from 'node:util';

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';
import type { DepartureMeeting } from '@common/interfaces/grpc/booking/v1/booking';
import { getProcessId } from '@common/utils/string.util';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { isMeetingDateForDeparture } from '@booking/departure-operations/domain/departure-meeting';
import { cancelObsoleteMeetingNotices } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import {
  departureCode,
  departureDateText,
} from '@booking/departure/repositories/departure.expression';

function meetingAuditFields(
  previous: DepartureMeeting | null,
  next: DepartureMeeting,
) {
  const fields: AuditField[] = [];

  if (previous?.date !== next.date || previous.time !== next.time) {
    fields.push({
      name: 'meetingAt',
      before: previous
        ? new Date(`${previous.date}T${previous.time}:00+07:00`).toISOString()
        : undefined,
      after: new Date(`${next.date}T${next.time}:00+07:00`).toISOString(),
    });
  }

  for (const name of [
    'locationName',
    'address',
    'mapsUrl',
    'contactPhone',
    'notes',
  ] as const) {
    if (previous?.[name] !== next[name]) {
      fields.push({ name });
    }
  }

  return fields;
}

export async function updateDepartureMeeting(
  manager: EntityManager,
  id: string,
  meeting: DepartureMeeting,
  actorUserId: string,
  clock: BookingClock,
  processId?: string,
) {
  const [departure] = await manager.query<
    {
      code: string;
      departureDate: string;
      operationStatus: string;
      meetingRevision: number;
      meeting: DepartureMeeting | null;
    }[]
  >(
    `
    SELECT ${departureCode} AS code,
      ${departureDateText} AS "departureDate",
      operation_status AS "operationStatus",
      meeting_revision AS "meetingRevision",
      meeting_details AS meeting
    FROM departures AS departure
    WHERE id = $1 AND deleted_at IS NULL
    FOR UPDATE
  `,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }
  if (!['preparing', 'gathering'].includes(departure.operationStatus)) {
    throw new ConflictException('DEPARTURE_ALREADY_DEPARTED');
  }
  if (!isMeetingDateForDeparture(meeting.date, departure.departureDate)) {
    throw new BadRequestException('INVALID_DEPARTURE_MEETING_DATE');
  }
  if (isDeepStrictEqual(departure.meeting, meeting)) {
    return false;
  }

  const previous = departure.meeting;
  const meetingScheduleChanged = Boolean(
    previous?.date &&
    previous.time &&
    previous.locationName &&
    previous.address &&
    (previous.date !== meeting.date ||
      previous.time !== meeting.time ||
      previous.locationName !== meeting.locationName ||
      previous.address !== meeting.address),
  );
  const revision = departure.meetingRevision + 1;
  const occurredAt = clock.now();

  await manager.query(
    `UPDATE departures SET meeting_details = $2, meeting_revision = $3
     WHERE id = $1`,
    [id, JSON.stringify(meeting), revision],
  );

  if (meetingScheduleChanged) {
    const owners = await manager.query<
      { id: string; code: string; customerUserId: string }[]
    >(
      `SELECT booking.id,${bookingCode} AS code,booking.data->>'customerUserId' AS "customerUserId"
         FROM bookings booking WHERE booking.departure_id=$1 AND booking.status='confirmed'
         AND booking.data->>'customerUserId'<>'' FOR UPDATE`,
      [id],
    );

    for (const booking of owners) {
      await notifyBookingOwner(manager, booking, {
        type: 'DEPARTURE_MEETING_CHANGED',
        occurredAt,
        occurrenceId: [booking.id, id, revision].join(':'),
        targetKind: 'CUSTOMER_MEETING',
        data: {
          meetingDate: meeting.date,
          meetingTime: meeting.time,
          locationName: meeting.locationName,
        },
        actorUserId,
        processId,
      });
    }
  }

  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'meeting_updated',
    details: { previous: departure.meeting, next: meeting },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.meeting',
    { id, code: departure.code },
    meetingAuditFields(departure.meeting, meeting),
  );
  await cancelObsoleteMeetingNotices(
    manager,
    id,
    revision,
    actorUserId,
    occurredAt,
    processId ?? getProcessId(),
  );

  return meetingScheduleChanged;
}
