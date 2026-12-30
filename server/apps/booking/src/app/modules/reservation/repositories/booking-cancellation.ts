import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import {
  notifyBookingOwner,
  syncRefundWork,
} from '@booking/reservation/repositories/booking-notification';
import type { SagaOrchestrationService } from '@common/saga-orchestration';
import { finishCheckout } from '@booking/reservation/repositories/booking-checkout';
import type { EntityManager } from 'typeorm';

import type {
  Booking,
  CancelBookingRequest,
  CancelCustomerBookingRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';

import {
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { invalidateDepartureAttendance } from '@booking/departure-operations/repositories/departure-attendance-state';
import { bookingCancelledEmail } from '@booking/reservation/domain/booking-email';
import {
  bookingDate,
  isBookingEditable,
} from '@booking/reservation/domain/booking-policy';
import { finishBookingCustomerRequest } from '@booking/reservation/repositories/booking-customer-request-query';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { recordHistory } from '@booking/reservation/repositories/booking-history.repository';
import {
  enqueuePaymentRevision,
  hasBookingCollections,
} from '@booking/reservation/repositories/booking-payment.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

export async function cancelBooking(
  bookings: ReservationRepository,
  request: CancelBookingRequest,
  context: GrpcCallContext,
  checkBalance: () => Promise<void>,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_CANCEL_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      if (
        departureOperationStatus === 'completed' ||
        departureOperationStatus === 'departed' ||
        (departureOperationStatus === 'cancelled'
          ? current.status === 'cancelled' ||
            current.customerRequest?.status === 'pending' ||
            !['customer_requested', 'departure_cancelled'].includes(
              request.reason,
            )
          : !isBookingEditable(current, now))
      ) {
        return undefined;
      }

      if (await hasBookingCollections(manager, current.id)) {
        await checkBalance();
      }

      const { customerRequest } = current;

      if (customerRequest?.status === 'pending') {
        const expired =
          !customerRequest.preserved &&
          customerRequest.expiresOn <= bookingDate(now);
        const resolution =
          customerRequest.type === 'cancellation' ? 'approved' : 'rejected';

        await finishBookingCustomerRequest(
          manager,
          customerRequest.id,
          expired ? 'expired' : resolution,
          now,
          {
            booking: current,
            actorUserId: request.actorUserId,
            processId: context.processId,
          },
          expired ? undefined : request.note || undefined,
        );
      }

      return saveCancellation(
        manager,
        bookings.sagas,
        current,
        request,
        { userId: request.actorUserId, type: 'staff' },
        now,
        context.processId,
      );
    },
  );
}

export function cancelCustomerBooking(
  bookings: ReservationRepository,
  request: CancelCustomerBookingRequest,
  context: GrpcCallContext,
  checkBalance: () => Promise<void>,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_CANCEL_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      if (
        departureOperationStatus === 'completed' ||
        departureOperationStatus === 'departed' ||
        current.status !== 'pending' ||
        current.departureDate <= bookingDate(now) ||
        current.paidVnd > 0 ||
        current.customerRequest?.status === 'pending' ||
        current.totalVnd === 0
      ) {
        return undefined;
      }

      if (await hasBookingCollections(manager, current.id)) {
        await checkBalance();
      }

      return saveCancellation(
        manager,
        bookings.sagas,
        current,
        request,
        { type: 'customer', userId: request.customerUserId },
        now,
        context.processId,
      );
    },
  );
}

export async function saveCancellation(
  manager: EntityManager,
  sagas: SagaOrchestrationService,
  current: Booking,
  request: { id: string; locale: string; reason: string; note?: string },
  actor: Extract<BookingAuditContext['actor'], { userId: string }>,
  occurredAt: Date,
  processId = getProcessId(),
  departureCancellation = false,
) {
  await manager.query(
    `UPDATE bookings SET status = 'cancelled', data = data || $2::jsonb WHERE id = $1`,
    [
      request.id,
      JSON.stringify({
        cancellationReason: request.reason,
        cancellationNote: request.note ?? '',
        cancelledBy: actor.userId,
        cancelledAt: occurredAt.toISOString(),
      }),
    ],
  );

  const checkoutRunId =
    current.status === 'pending'
      ? await finishCheckout(manager, sagas, current.id, {
          status: 'cancelled',
          processId,
          closePayments: departureCancellation ? false : undefined,
        })
      : undefined;

  if (!checkoutRunId && !departureCancellation) {
    await enqueuePaymentRevision(
      manager,
      { referenceId: current.id, cancelled: true },
      processId,
    );
  }

  if (current.status === 'confirmed') {
    await invalidateDepartureAttendance(
      manager,
      current.departureId,
      current.id,
      occurredAt,
    );
  }

  const updated = await getBooking(manager, request.id, request.locale);

  if (current.departureOperationStatus === 'cancelled') {
    await setNotificationProcessId(manager, processId);
    await manager.query(
      `UPDATE departure_cancellation_bookings SET progress=$3,refund_target_vnd=$4,refund_confirmed_at=$5
      WHERE departure_id=$1 AND booking_id=$2`,
      [
        current.departureId,
        current.id,
        (updated.refundableVnd ?? 0) > 0 ? 'awaiting_refund' : 'resolved',
        updated.paidVnd,
        occurredAt,
      ],
    );
  }

  await recordHistory(
    manager,
    'cancelled',
    actor.userId,
    occurredAt,
    current,
    updated,
  );

  await recordBookingAudit(
    manager,
    { actor, occurredAt, processId },
    'booking.cancel',
    { id: updated.id, code: updated.code },
    [{ name: 'status', before: current.status, after: updated.status }],
  );

  await syncRefundWork(manager, updated, occurredAt, processId, actor.userId);

  if (departureCancellation) {
    return updated;
  }

  await notifyBookingOwner(manager, updated, {
    type: 'BOOKING_CANCELLED',
    occurredAt,
    actorUserId: actor.userId,
    data: { reason: request.reason },
    processId,
  });

  const { customerRequest } = updated;
  const resolutionReason =
    customerRequest?.type === 'cancellation' &&
    customerRequest.status === 'approved'
      ? customerRequest.resolutionReason
      : undefined;

  await enqueueBookingEmail(
    manager,
    updated,
    'cancelled',
    (locale) =>
      bookingCancelledEmail(
        updated.code,
        updated.paidVnd > 0,
        locale,
        resolutionReason,
      ),
    processId,
  );

  return { ...updated, checkoutRunId };
}
