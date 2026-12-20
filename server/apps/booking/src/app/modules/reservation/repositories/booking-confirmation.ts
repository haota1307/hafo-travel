import type { EntityManager } from 'typeorm';

import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { recordHistory } from '@booking/reservation/repositories/booking-history.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';

export async function confirmBooking(
  manager: EntityManager,
  current: Booking,
  context: BookingAuditContext & { occurredAt: Date },
  locale: string,
  note = '',
) {
  const { actor, occurredAt } = context;
  const confirmedBy = 'userId' in actor ? actor.userId : 'system';

  await manager.query(
    `UPDATE bookings SET status = 'confirmed', data = data || $2::jsonb WHERE id = $1`,
    [
      current.id,
      JSON.stringify({
        confirmedBy,
        confirmedAt: occurredAt.toISOString(),
        confirmationNote: note,
      }),
    ],
  );

  const saved = await getBooking(manager, current.id, locale);

  await recordHistory(
    manager,
    'confirmed',
    confirmedBy,
    occurredAt,
    current,
    saved,
  );
  await recordBookingAudit(
    manager,
    context,
    'booking.confirm',
    { id: saved.id, code: saved.code },
    [{ name: 'status', before: current.status, after: saved.status }],
  );

  return saved;
}
