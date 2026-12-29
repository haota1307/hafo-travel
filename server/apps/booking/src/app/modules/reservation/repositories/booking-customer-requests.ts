import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { notifyBookingRequest } from '@booking/reservation/repositories/booking-notification';
import { randomUUID } from 'node:crypto';

import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type {
  Booking,
  RequestCustomerBookingCancellationRequest,
  RequestCustomerBookingDepartureChangeInput,
  ResolveBookingCancellationRequestInput,
  WithdrawCustomerBookingRequestInput,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  bookingDate,
  canCustomerRequestCancellation,
  canCustomerRequestDepartureChange,
} from '@booking/reservation/domain/booking-policy';
import { bookingRequestEmail } from '@booking/reservation/domain/booking-email';
import { saveCancellation } from '@booking/reservation/repositories/booking-cancellation';
import {
  quoteDepartureChange,
  saveDepartureChange,
} from '@booking/reservation/repositories/booking-change-departure';
import { finishBookingCustomerRequest } from '@booking/reservation/repositories/booking-customer-request-query';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { enqueuePaymentRevision } from '@booking/reservation/repositories/booking-payment.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

export async function createBookingCustomerRequest(
  manager: EntityManager,
  booking: Booking,
  type: 'cancellation' | 'departure_change',
  reason: string,
  expiresOn: string,
  now: Date,
  context: GrpcCallContext,
  proposal?: {
    departureId: string;
    departureDate: string;
    totalVnd: number;
    priceDifferenceVnd: number;
  },
) {
  const id = randomUUID();

  await manager.query(
    `INSERT INTO booking_customer_requests
       (id, booking_id, type, status, reason, created_at, expires_on,
        proposed_departure_id, proposed_departure_date, proposed_total_vnd, price_difference_vnd,preserved)
     VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      booking.id,
      type,
      reason,
      now,
      expiresOn,
      proposal?.departureId,
      proposal?.departureDate,
      proposal?.totalVnd,
      proposal?.priceDifferenceVnd,
      booking.departureOperationStatus === 'cancelled',
    ],
  );

  if (booking.departureOperationStatus === 'cancelled') {
    await setNotificationProcessId(manager, context.processId);
    const [, count] = await manager.query<[unknown[], number]>(
      `UPDATE departure_cancellation_bookings SET request_id=$1,progress=$2
       WHERE departure_id=$3 AND booking_id=$4 AND request_id IS NULL
         AND progress IN ('awaiting_contact','awaiting_response','change_requested','refund_requested')`,
      [
        id,
        type === 'departure_change' ? 'change_requested' : 'refund_requested',
        booking.departureId,
        booking.id,
      ],
    );

    if (count !== 1) {
      throw new ConflictException('BOOKING_REQUEST_UNAVAILABLE');
    }

    return;
  }

  await notifyBookingRequest(
    manager,
    booking,
    { id, type, status: 'pending' },
    now,
    booking.customerUserId,
    context.processId,
  );

  await enqueuePaymentRevision(
    manager,
    { referenceId: booking.id, closeRequests: true },
    context.processId,
  );
}

export function requestBookingCancellation(
  bookings: ReservationRepository,
  request: RequestCustomerBookingCancellationRequest,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_REQUEST_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      if (
        !canCustomerRequestCancellation(
          { ...current, departureOperationStatus },
          now,
        )
      ) {
        return undefined;
      }

      await createBookingCustomerRequest(
        manager,
        current,
        'cancellation',
        request.reason,
        current.departureDate,
        now,
        context,
      );

      return current;
    },
  );
}

export function requestBookingDepartureChange(
  bookings: ReservationRepository,
  request: RequestCustomerBookingDepartureChangeInput,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_REQUEST_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      if (
        !canCustomerRequestDepartureChange(
          { ...current, departureOperationStatus },
          now,
        )
      ) {
        return undefined;
      }

      const quote = await quoteDepartureChange(
        manager,
        current,
        request.departureId,
        now,
        true,
      );

      if (departureOperationStatus === 'cancelled') {
        quote.priceDifferenceVnd = quote.totalVnd - (current.retainedVnd ?? 0);
      }

      if (quote.departureDate !== request.expectedDepartureDate) {
        throw new ConflictException('BOOKING_DEPARTURE_UNAVAILABLE');
      }
      if (
        quote.totalVnd !== request.expectedTotalVnd ||
        quote.priceDifferenceVnd !== request.expectedPriceDifferenceVnd
      ) {
        throw new ConflictException('BOOKING_DEPARTURE_PRICE_CHANGED');
      }

      await createBookingCustomerRequest(
        manager,
        current,
        'departure_change',
        '',
        current.departureDate < quote.departureDate
          ? current.departureDate
          : quote.departureDate,
        now,
        context,
        { ...quote, departureId: request.departureId },
      );

      return current;
    },
    [request.departureId],
  );
}

export async function rejectBookingCustomerRequest(
  manager: EntityManager,
  booking: Booking,
  type: 'cancellation' | 'departure_change',
  request: ResolveBookingCancellationRequestInput,
  now: Date,
  context: GrpcCallContext,
) {
  await finishBookingCustomerRequest(
    manager,
    request.requestId,
    'rejected',
    now,
    {
      booking: booking,
      actorUserId: request.actorUserId,
      processId: context.processId,
    },
    request.reason,
  );

  await enqueueBookingEmail(
    manager,
    booking,
    `customer-request:${request.requestId}`,
    (locale) =>
      bookingRequestEmail(
        booking.code,
        type,
        'rejected',
        locale,
        request.reason,
      ),
    context.processId,
  );

  return getBooking(manager, booking.id, request.locale);
}

export function withdrawBookingCustomerRequest(
  bookings: ReservationRepository,
  request: WithdrawCustomerBookingRequestInput,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_REQUEST_UNAVAILABLE',
    async (manager, current, now) => {
      const { customerRequest } = current;
      const today = bookingDate(now);

      if (
        customerRequest?.id !== request.requestId ||
        customerRequest.status !== 'pending' ||
        (!customerRequest.preserved &&
          (customerRequest.expiresOn <= today ||
            current.departureDate <= today))
      ) {
        return undefined;
      }

      await finishBookingCustomerRequest(
        manager,
        request.requestId,
        'withdrawn',
        now,
        {
          booking: current,
          actorUserId: current.customerUserId,
          processId: context.processId,
        },
      );

      return current;
    },
  );
}

export function resolveBookingCancellationRequest(
  bookings: ReservationRepository,
  request: ResolveBookingCancellationRequestInput & {
    decision: 'approved' | 'rejected';
  },
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_REQUEST_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      const { customerRequest } = current;
      const today = bookingDate(now);

      if (
        (request.decision === 'approved' &&
          (departureOperationStatus === 'completed' ||
            departureOperationStatus === 'departed')) ||
        customerRequest?.id !== request.requestId ||
        customerRequest.type !== 'cancellation' ||
        customerRequest.status !== 'pending' ||
        (!customerRequest.preserved &&
          (customerRequest.expiresOn <= today ||
            current.departureDate <= today)) ||
        (request.decision === 'approved' &&
          (current.status === 'cancelled' ||
            (current.status !== 'confirmed' && current.paidVnd === 0)))
      ) {
        return undefined;
      }
      if (request.decision === 'rejected') {
        return rejectBookingCustomerRequest(
          manager,
          current,
          customerRequest.type,
          request,
          now,
          context,
        );
      }

      await finishBookingCustomerRequest(
        manager,
        request.requestId,
        request.decision,
        now,
        {
          booking: current,
          actorUserId: request.actorUserId,
          processId: context.processId,
        },
        request.reason,
      );

      await enqueuePaymentRevision(
        manager,
        { referenceId: current.id, cancelled: true },
        context.processId,
      );

      const updated = await saveCancellation(
        manager,
        current,
        { ...request, reason: 'customer_requested', note: request.reason },
        { userId: request.actorUserId, type: 'staff' },
        now,
        context.processId,
      );

      return updated;
    },
  );
}

export function resolveBookingDepartureRequest(
  bookings: ReservationRepository,
  request: ResolveBookingCancellationRequestInput & {
    decision: 'approved' | 'rejected';
  },
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_REQUEST_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      const { customerRequest } = current;
      const today = bookingDate(now);

      if (
        (request.decision === 'approved' &&
          (departureOperationStatus === 'completed' ||
            departureOperationStatus === 'departed')) ||
        customerRequest?.id !== request.requestId ||
        customerRequest.type !== 'departure_change' ||
        customerRequest.status !== 'pending' ||
        (!customerRequest.preserved &&
          (customerRequest.expiresOn <= today ||
            current.departureDate <= today)) ||
        !customerRequest.proposedDepartureId
      ) {
        return undefined;
      }

      if (request.decision === 'rejected') {
        return rejectBookingCustomerRequest(
          manager,
          current,
          customerRequest.type,
          request,
          now,
          context,
        );
      }
      if (current.status !== 'confirmed') {
        return undefined;
      }

      const departureId = customerRequest.proposedDepartureId;
      const quote = await quoteDepartureChange(
        manager,
        current,
        departureId,
        now,
        true,
      );

      if (
        customerRequest.preserved &&
        customerRequest.priceDifferenceVnd ===
          quote.totalVnd - (current.retainedVnd ?? 0)
      ) {
        quote.priceDifferenceVnd = customerRequest.priceDifferenceVnd;
      }

      if (quote.departureDate !== customerRequest.proposedDepartureDate) {
        throw new ConflictException('BOOKING_DEPARTURE_UNAVAILABLE');
      }
      if (
        quote.totalVnd !== customerRequest.proposedTotalVnd ||
        quote.priceDifferenceVnd !== customerRequest.priceDifferenceVnd
      ) {
        throw new ConflictException('BOOKING_DEPARTURE_PRICE_CHANGED');
      }

      await finishBookingCustomerRequest(
        manager,
        request.requestId,
        request.decision,
        now,
        {
          booking: current,
          actorUserId: request.actorUserId,
          processId: context.processId,
        },
        request.reason,
      );

      return saveDepartureChange(
        bookings,
        manager,
        current,
        { ...request, departureId },
        quote,
        now,
        context,
      );
    },
    ({ customerRequest }) => {
      if (request.decision === 'rejected') {
        return [];
      }
      if (
        customerRequest?.id !== request.requestId ||
        !customerRequest.proposedDepartureId
      ) {
        throw new ConflictException('BOOKING_REQUEST_UNAVAILABLE');
      }

      return [customerRequest.proposedDepartureId];
    },
  );
}
