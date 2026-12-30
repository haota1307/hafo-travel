import { syncRefundWork } from '@booking/reservation/repositories/booking-notification';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import { SagaOrchestrationService } from '@common/saga-orchestration';
import { finishCheckout } from '@booking/reservation/repositories/booking-checkout';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';
import {
  notifyBookingOwner,
  notifyBookingRequest,
} from '@booking/reservation/repositories/booking-notification';

import { recordBookingAudit } from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import {
  bookingHoldExpiredEmail,
  bookingRequestEmail,
} from '@booking/reservation/domain/booking-email';
import { bookingDate } from '@booking/reservation/domain/booking-policy';
import { customerRequestExpiresOn } from '@booking/reservation/repositories/booking-customer-request-query';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { recordHistory } from '@booking/reservation/repositories/booking-history.repository';
import { enqueuePaymentRevision } from '@booking/reservation/repositories/booking-payment.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';

@Injectable()
export class BookingExpiryRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly sagas: SagaOrchestrationService,
  ) {}

  async expire(
    id?: string,
    context: GrpcCallContext = { deadline: Date.now() + 1000 },
    customerUserId?: string,
  ) {
    const trips = await this.dataSource.query<{ id: string }[]>(
      `SELECT DISTINCT departure_id AS id FROM bookings
       WHERE status = 'pending' AND hold_expires_at <= $1 AND ($2::uuid IS NULL OR id = $2)
         AND ($3::text IS NULL OR data->>'customerUserId' = $3)
       ORDER BY departure_id`,
      [this.clock.now().toISOString(), id, customerUserId],
    );

    for (const trip of trips) {
      await this.dataSource.transaction(async (manager) => {
        await manager.query(
          'SELECT id FROM departures WHERE id = $1 FOR UPDATE',
          [trip.id],
        );

        const now = this.clock.now();
        const bookings = await manager.query<{ id: string }[]>(
          `SELECT id FROM bookings
           WHERE departure_id = $1 AND status = 'pending' AND hold_expires_at <= $2 AND ($3::uuid IS NULL OR id = $3)
             AND ($4::text IS NULL OR data->>'customerUserId' = $4)
           ORDER BY id FOR UPDATE`,
          [trip.id, now.toISOString(), id, customerUserId],
        );

        for (const booking of bookings) {
          const current = await getBooking(manager, booking.id, 'vi');

          await this.expireBooking(manager, current, now, context);
        }
      });
    }

    await this.expireCustomerRequests(id, context, customerUserId);
  }

  expireCustomerRequests(
    id: string | undefined,
    context: GrpcCallContext,
    customerUserId?: string,
  ) {
    const now = this.clock.now();

    return this.dataSource.transaction(async (manager) => {
      const expired = await manager.query<
        {
          id: string;
          bookingId: string;
          type: 'cancellation' | 'departure_change';
        }[]
      >(
        `WITH due AS MATERIALIZED (
           SELECT booking.id FROM booking_customer_requests request
           JOIN bookings booking ON booking.id = request.booking_id
           JOIN departures departure ON departure.id = booking.departure_id
           LEFT JOIN departures proposed ON proposed.id = request.proposed_departure_id
           WHERE request.status = 'pending' AND NOT request.preserved
             AND ${customerRequestExpiresOn} <= $1::date
             AND ($2::uuid IS NULL OR booking.id = $2)
             AND ($3::text IS NULL OR booking.data->>'customerUserId' = $3)
           ORDER BY booking.id FOR UPDATE OF booking
         ), expired AS (
           UPDATE booking_customer_requests request
           SET status = 'expired', resolved_at = $4
           FROM due WHERE request.booking_id = due.id AND request.status = 'pending' AND NOT request.preserved
             AND least(request.expires_on,
               (SELECT departure.departure_date FROM bookings booking
                JOIN departures departure ON departure.id = booking.departure_id WHERE booking.id = due.id),
               (SELECT proposed.departure_date FROM departures proposed
                WHERE proposed.id = request.proposed_departure_id)) <= $1::date
           RETURNING request.id, request.booking_id, request.type
         )
         SELECT id, booking_id AS "bookingId", type FROM expired`,
        [bookingDate(now), id, customerUserId, now],
      );

      for (const request of expired) {
        const booking = await getBooking(manager, request.bookingId, 'vi');

        await notifyBookingRequest(
          manager,
          booking,
          { ...request, status: 'expired' },
          now,
          undefined,
          context.processId,
        );

        await enqueueBookingEmail(
          manager,
          booking,
          `customer-request:${request.id}`,
          (locale) =>
            bookingRequestEmail(booking.code, request.type, 'expired', locale),
          context.processId,
        );
      }
    });
  }

  async expireBooking(
    manager: EntityManager,
    current: Booking,
    now: Date,
    context: GrpcCallContext,
  ) {
    const { processId = getProcessId() } = context;

    const recorded = await finishCheckout(manager, this.sagas, current.id, {
      status: 'expired',
      processId,
    });

    if (!recorded) {
      await enqueuePaymentRevision(
        manager,
        { referenceId: current.id, cancelled: true },
        processId,
      );
    }

    await manager.query(
      `UPDATE bookings SET status = 'cancelled', data = data || '{"cancellationReason":"hold_expired"}'::jsonb WHERE id = $1`,
      [current.id],
    );

    const saved: Booking = {
      ...current,
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    };

    if ((current.retainedVnd ?? 0) > 0) {
      await syncRefundWork(
        manager,
        { ...saved, refundableVnd: current.retainedVnd },
        now,
        processId,
      );
    }

    await recordHistory(manager, 'expired', 'system', now, current, saved);
    await notifyBookingOwner(manager, current, {
      type: 'BOOKING_HOLD_EXPIRED',
      occurredAt: now,
      processId,
    });

    await enqueueBookingEmail(
      manager,
      current,
      'hold-expired',
      (locale) => bookingHoldExpiredEmail(current.code, locale),
      processId,
    );

    await recordBookingAudit(
      manager,
      { actor: { type: 'system' }, occurredAt: now, processId },
      'booking.expire',
      { id: current.id, code: current.code },
      [
        { name: 'status', before: current.status, after: saved.status },
        { name: 'cancellationReason', after: saved.cancellationReason },
      ],
    );
  }
}
