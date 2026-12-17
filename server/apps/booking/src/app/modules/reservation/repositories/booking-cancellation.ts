import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { isBookingEditable } from '@booking/reservation/domain/booking-policy';

import type { CancelBookingRequest } from '@common/interfaces/grpc/booking/v1/booking';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

export async function cancelBooking(
  bookings: ReservationRepository,
  request: CancelBookingRequest,
  processId?: string,
) {
  return bookings.withLockedBooking(
    request,
    'BOOKING_CANCEL_UNAVAILABLE',
    async (manager, current, now) => {
      if (!isBookingEditable(current, now)) {
        return undefined;
      }

      await manager.query(
        `UPDATE bookings SET status = 'cancelled', data = data || $2::jsonb WHERE id = $1`,
        [
          request.id,
          JSON.stringify({
            cancellationReason: request.reason,
            cancellationNote: request.note ?? '',
            cancelledBy: request.actorUserId,
            cancelledAt: now.toISOString(),
          }),
        ],
      );

      const updated = await bookings.get(request.id, request.locale, manager);

      await bookings.recordHistory(
        manager,
        'cancelled',
        request.actorUserId,
        now,
        current,
        updated,
      );

      await recordBookingAudit(
        manager,
        staffBookingAudit(request.actorUserId, now, processId),
        'booking.cancel',
        { id: updated.id, code: updated.code },
        [{ name: 'status', before: current.status, after: updated.status }],
      );

      return updated;
    },
  );
}
