import type { EntityManager } from 'typeorm';

import type { SagaOrchestrationService } from '@common/saga-orchestration';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { finishCheckout } from '@booking/reservation/repositories/booking-checkout';
import { recordHistory } from '@booking/reservation/repositories/booking-history.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';

export async function confirmBooking(
  manager: EntityManager,
  sagas: SagaOrchestrationService,
  current: Booking,
  context: BookingAuditContext & { occurredAt: Date },
  locale: string,
  note = '',
  receipt?: { id: string; amount: number; paidInFull: boolean },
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

  await finishCheckout(manager, sagas, current.id, { status: 'confirmed' });

  const saved = await getBooking(manager, current.id, locale);

  await notifyBookingOwner(manager, saved, {
    type: receipt
      ? receipt.paidInFull
        ? 'BOOKING_PAID_CONFIRMED'
        : 'BOOKING_DEPOSIT_CONFIRMED'
      : 'BOOKING_CONFIRMED',
    occurredAt,
    occurrenceId: receipt?.id,
    data: receipt ? { amountVnd: String(receipt.amount) } : undefined,
    payment: !!receipt,
    actorUserId: actor.type === 'staff' ? actor.userId : undefined,
    processId: context.processId,
  });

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
