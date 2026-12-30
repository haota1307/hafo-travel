import type { EntityManager } from 'typeorm';

import type { SagaOrchestrationService } from '@common/saga-orchestration';

import { hasBookingCollections } from '@booking/reservation/repositories/booking-payment.repository';

export type CheckoutResult = {
  status: 'confirmed' | 'expired' | 'cancelled';
  closePayments?: boolean;
  processId?: string;
};

export async function checkoutRunId(manager: EntityManager, bookingId: string) {
  const [booking] = await manager.query<{ runId: string | null }[]>(
    'SELECT checkout_run_id AS "runId" FROM bookings WHERE id = $1',
    [bookingId],
  );

  return booking?.runId ?? undefined;
}

export async function finishCheckout(
  manager: EntityManager,
  sagas: SagaOrchestrationService,
  bookingId: string,
  result: CheckoutResult,
) {
  const runId = await checkoutRunId(manager, bookingId);

  if (!runId) {
    return;
  }

  const closePayments =
    result.closePayments !== false &&
    result.status !== 'confirmed' &&
    (await hasBookingCollections(manager, bookingId));

  const recorded = await sagas.recordDecision({
    transaction: manager,
    runId,
    step: 'awaitConfirmation',
    result: { ...result, closePayments },
  });

  return recorded ? runId : undefined;
}
