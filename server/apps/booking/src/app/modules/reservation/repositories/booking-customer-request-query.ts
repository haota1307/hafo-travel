import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { notifyBookingRequest } from '@booking/reservation/repositories/booking-notification';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type { EntityManager } from 'typeorm';

export const customerRequestExpiresOn =
  'least(request.expires_on, departure.departure_date, proposed.departure_date)';

const customerRequestFields = `jsonb_strip_nulls(jsonb_build_object(
    'id', request.id, 'type', request.type, 'status', request.status, 'reason', request.reason,
    'createdAt', to_char(request.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'preserved', nullif(request.preserved,false),
    'expiresOn', to_char(${customerRequestExpiresOn}, 'YYYY-MM-DD'),
    'resolvedAt', to_char(request.resolved_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'resolutionReason', request.resolution_reason,
    'proposedDepartureId', request.proposed_departure_id,
    'proposedDepartureDate', to_char(request.proposed_departure_date, 'YYYY-MM-DD'),
    'proposedTotalVnd', request.proposed_total_vnd,
    'priceDifferenceVnd', request.price_difference_vnd
  ))`;

export const bookingRequestHistory = `
  SELECT ${customerRequestFields} AS item FROM booking_customer_requests request
  JOIN bookings booking ON booking.id=request.booking_id
  JOIN departures departure ON departure.id=booking.departure_id
  LEFT JOIN departures proposed ON proposed.id=request.proposed_departure_id
  WHERE request.booking_id=$1 ORDER BY request.sequence DESC
`;

export const customerRequestProjection = `(
  SELECT ${customerRequestFields} FROM booking_customer_requests request
  LEFT JOIN departures proposed ON proposed.id = request.proposed_departure_id
  WHERE request.booking_id = booking.id ORDER BY request.sequence DESC LIMIT 1
)`;

export const hasPendingCustomerRequest = `EXISTS (
  SELECT 1 FROM booking_customer_requests request
  WHERE request.booking_id = booking.id AND request.status = 'pending'
)`;

export async function wasCustomerRequestPending(
  manager: EntityManager,
  bookingId: string,
  matchedAt: string,
) {
  const [request] = await manager.query<{ id: string }[]>(
    `SELECT id FROM booking_customer_requests
     WHERE booking_id = $1 AND created_at <= $2
       AND (resolved_at IS NULL OR resolved_at > $2) LIMIT 1`,
    [bookingId, matchedAt],
  );

  return Boolean(request);
}

export async function finishBookingCustomerRequest(
  manager: EntityManager,
  id: string,
  status: 'withdrawn' | 'approved' | 'rejected' | 'expired',
  now: Date,
  {
    booking,
    actorUserId,
    processId,
  }: { booking: Booking; actorUserId?: string; processId?: string },
  reason?: string,
) {
  await manager.query(
    `UPDATE booking_customer_requests
     SET status = $2, resolved_at = $3, resolution_reason = $4
     WHERE id = $1 AND status = 'pending'`,
    [id, status, now, reason],
  );

  if (booking.customerRequest?.id === id) {
    await notifyBookingRequest(
      manager,
      booking,
      { ...booking.customerRequest, status },
      now,
      actorUserId,
      processId,
    );
  }

  if (status === 'withdrawn' || status === 'rejected') {
    await setNotificationProcessId(manager, processId);
    await manager.query(
      `UPDATE departure_cancellation_bookings SET request_id=null,progress='awaiting_response'
    WHERE request_id=$1 AND progress IN ('change_requested','refund_requested')`,
      [id],
    );
  }
}
