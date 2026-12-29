import {
  bookingRefundBalance,
  remainingVnd,
} from '@booking/reservation/repositories/booking-query';

export const bookingInAppReminderSchedule = `
  FROM bookings booking
  JOIN departures departure ON departure.id = booking.departure_id
  CROSS JOIN LATERAL (
    SELECT departure.departure_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS departure_at
  ) trip
  CROSS JOIN LATERAL (
    VALUES
      ('hold', booking.hold_expires_at - interval '10 minutes', booking.hold_expires_at, booking.status = 'pending'),
      ('departure', (departure.departure_date - 3)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', trip.departure_at, true),
      ('balance', trip.departure_at - interval '24 hours 1 minute', trip.departure_at - interval '1 minute', booking.status = 'confirmed')
  ) reminder(kind, due_at, deadline, active)
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(collection.amount), 0) AS paid
    FROM booking_collections collection
    JOIN booking_receipts receipt ON receipt.collection_id = collection.id
    WHERE collection.booking_id = booking.id AND NOT receipt.voided
  ) receipts
  ${bookingRefundBalance}
  WHERE booking.status IN ('pending', 'confirmed')
    AND (booking.status = 'confirmed' OR booking.hold_expires_at > $1)
    AND booking.data->>'customerUserId' <> ''
    AND trip.departure_at > $1
    AND reminder.active
    AND booking.created_at <= reminder.due_at
    AND reminder.due_at <= $1 AND reminder.deadline > $1
    AND (${remainingVnd}) > 0
    AND NOT EXISTS (
      SELECT 1 FROM booking_history history
      WHERE history.booking_id = booking.id AND history.action = 'departure_changed'
        AND history.created_at > reminder.due_at
    )
    AND NOT EXISTS (
      SELECT 1 FROM booking_customer_requests request
      WHERE request.booking_id = booking.id
        AND (request.status = 'pending' OR (
          request.created_at <= reminder.due_at AND request.resolved_at > reminder.due_at
        ))
    )
`;

export const bookingPaymentReminderSchedule = `
  ${bookingInAppReminderSchedule}
  AND (reminder.kind <> 'balance' OR receipts.paid > 0)
`;
