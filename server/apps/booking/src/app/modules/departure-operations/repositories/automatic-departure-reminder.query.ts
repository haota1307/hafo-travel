import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { hasPendingCustomerRequest } from '@booking/reservation/repositories/booking-customer-request-query';

const meetingAt = `(NULLIF(departure.meeting_details->>'date', '')::date +
  NULLIF(departure.meeting_details->>'time', '')::time) AT TIME ZONE 'Asia/Ho_Chi_Minh'`;

const automaticReminderCandidates = `
  FROM bookings booking
  JOIN departures departure ON departure.id = booking.departure_id
  CROSS JOIN LATERAL (SELECT ${meetingAt} AS meeting_at) schedule
`;

const automaticReminderDue = `
  booking.status = 'confirmed'
  AND departure.deleted_at IS NULL
  AND departure.operation_status IN ('preparing','gathering')
  AND NULLIF(btrim(departure.meeting_details->>'locationName'), '') IS NOT NULL
  AND NULLIF(btrim(departure.meeting_details->>'address'), '') IS NOT NULL
  AND schedule.meeting_at - interval '24 hours' <= $1
  AND $1 < schedule.meeting_at
`;

export const eligibleMeetingReminders = `
  ${automaticReminderCandidates}
  WHERE ${automaticReminderDue}
    AND NULLIF(booking.data->>'customerUserId','') IS NOT NULL
    AND NOT ${hasPendingCustomerRequest}
`;

export const dueMeetingReminders = `
  SELECT booking.id,${bookingCode} AS code,booking.departure_id AS "departureId", booking.data->>'customerUserId' AS "customerUserId",
  departure.meeting_details AS meeting
  ${eligibleMeetingReminders}
    AND NOT EXISTS (SELECT 1 FROM booking_meeting_reminders notice WHERE notice.booking_id=booking.id AND notice.departure_id=departure.id)
  ORDER BY schedule.meeting_at,booking.id LIMIT $2 FOR UPDATE OF departure,booking SKIP LOCKED
`;

const sentReminder = `
  SELECT 1 FROM departure_notifications notice
  WHERE notice.departure_id = departure.id AND notice.booking_id = booking.id
    AND notice.kind IN ('automatic_reminder', 'manual_reminder')
    AND notice.status = 'sent'
`;

const pendingManualReminder = `
  SELECT 1 FROM departure_notifications notice
  WHERE notice.departure_id = departure.id AND notice.booking_id = booking.id
    AND notice.kind = 'manual_reminder' AND notice.status = 'pending'
    AND notice.meeting_revision = departure.meeting_revision
`;

export const findAutomaticReminderCandidates = `
  SELECT booking.id AS "bookingId", departure.id AS "departureId"
  ${automaticReminderCandidates}
  WHERE ${automaticReminderDue}
    AND ($2::uuid IS NULL OR booking.id > $2)
    AND (NULLIF(btrim(booking.data->>'email'), '') IS NOT NULL
      OR NULLIF(booking.data->>'customerUserId', '') IS NOT NULL)
    AND NOT ${hasPendingCustomerRequest}
    AND NOT EXISTS (${sentReminder})
    AND NOT EXISTS (${pendingManualReminder})
    AND NOT EXISTS (
      SELECT 1 FROM departure_notifications notice
      WHERE notice.departure_id = departure.id AND notice.booking_id = booking.id
        AND notice.kind = 'automatic_reminder' AND notice.status IN ('pending', 'failed')
        AND notice.meeting_revision = departure.meeting_revision
    )
  ORDER BY booking.id LIMIT $3
`;

export const getAutomaticReminderState = `
  SELECT CASE
    WHEN EXISTS (${sentReminder}) THEN 'unavailable'
    WHEN ${hasPendingCustomerRequest} OR EXISTS (${pendingManualReminder}) THEN 'deferred'
    WHEN EXISTS (
      SELECT 1 FROM departure_notifications notice
      WHERE notice.departure_id = departure.id AND notice.booking_id = booking.id
        AND notice.kind = 'automatic_reminder' AND notice.status IN ('pending', 'failed')
        AND notice.meeting_revision = departure.meeting_revision
        AND notice.id IS DISTINCT FROM $4::uuid
    ) THEN 'unavailable'
    ELSE 'ready' END AS state
  ${automaticReminderCandidates}
  WHERE ${automaticReminderDue} AND departure.id = $2 AND booking.id = $3
`;
