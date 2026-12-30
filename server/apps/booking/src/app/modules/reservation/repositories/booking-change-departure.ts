import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import type {
  Booking,
  ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import { occupiedSeatsQuery } from '@booking/common/departure-capacity.expression';
import { invalidateDepartureAttendance } from '@booking/departure-operations/repositories/departure-attendance-state';
import { bookingDepartureChangedEmail } from '@booking/reservation/domain/booking-email';
import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingDate,
  bookingHoldCutoff,
  bookingTotal,
  isBookingEditable,
} from '@booking/reservation/domain/booking-policy';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import {
  recordHistory,
  recordEdit,
} from '@booking/reservation/repositories/booking-history.repository';
import { capCancellationRefunds } from '@booking/reservation/repositories/booking-payment.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

type DeparturePricing = {
  tourId: string;
  departureDate: string;
  guestAgeRules?: Booking['guestAgeRules'];
  priceVnd: string;
  childPriceVnd: string | null;
  infantPriceVnd: string | null;
};

export function departureChangePrice(
  current: Booking,
  target: DeparturePricing,
) {
  if (
    (current.childCount > 0 && target.childPriceVnd === null) ||
    (current.infantCount > 0 && target.infantPriceVnd === null)
  ) {
    throw new BadRequestException('BOOKING_PRICE_UNAVAILABLE');
  }

  const guestAgeRules =
    target.tourId === current.tourId
      ? current.guestAgeRules
      : target.guestAgeRules;

  validateBookingPassengers(current.passengers, {
    ...current,
    guestAgeRules,
    departureDate: target.departureDate,
  });

  const adultPriceVnd = Number(target.priceVnd);
  const childPriceVnd =
    target.childPriceVnd === null ? null : Number(target.childPriceVnd);
  const infantPriceVnd =
    target.infantPriceVnd === null ? null : Number(target.infantPriceVnd);
  const totalVnd = bookingTotal({
    ...current,
    adultPriceVnd,
    childPriceVnd: childPriceVnd ?? undefined,
    infantPriceVnd: infantPriceVnd ?? undefined,
  });

  return {
    guestAgeRules,
    adultPriceVnd,
    childPriceVnd,
    infantPriceVnd,
    totalVnd,
    priceDifferenceVnd: totalVnd - current.totalVnd,
    departureDate: target.departureDate,
  };
}

export async function quoteDepartureChange(
  manager: EntityManager,
  current: Booking,
  departureId: string,
  now: Date,
  customer = false,
) {
  const today = bookingDate(now);

  const [target] = await manager.query<
    {
      tourId: string;
      guestAgeRules: Booking['guestAgeRules'];
      departureDate: string;
      status: string;
      operationStatus: string;
      capacity: number;
      priceVnd: string;
      childPriceVnd: string | null;
      infantPriceVnd: string | null;
      deleted: boolean;
    }[]
  >(
    `SELECT departure.tour_id AS "tourId", to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate", departure.status, departure.operation_status AS "operationStatus", departure.capacity,
   jsonb_build_object('childMinAge', COALESCE(tour.child_min_age, 2),
     'adultMinAge', COALESCE(tour.adult_min_age, 12)) AS "guestAgeRules",
   departure.price_vnd AS "priceVnd", departure.child_price_vnd AS "childPriceVnd", departure.infant_price_vnd AS "infantPriceVnd",
   departure.deleted_at IS NOT NULL OR tour.deleted_at IS NOT NULL OR EXISTS (
      SELECT 1 FROM departure_operation_history WHERE departure_id=departure.id AND action='departure_confirmed'
    ) AS deleted FROM departures departure JOIN tours tour ON tour.id = departure.tour_id WHERE departure.id = $1 FOR SHARE OF tour`,
    [departureId],
  );

  if (
    !target ||
    target.deleted ||
    target.status !== 'open' ||
    !['preparing', 'gathering'].includes(target.operationStatus) ||
    target.departureDate < today ||
    (customer &&
      (target.tourId !== current.tourId ||
        target.departureDate === today ||
        departureId === current.departureId))
  ) {
    throw new ConflictException('BOOKING_DEPARTURE_UNAVAILABLE');
  }
  if (current.status === 'pending' && target.departureDate === today) {
    throw new BadRequestException('BOOKING_CONFIRM_REQUIRED');
  }

  const [{ occupied }] = await manager.query<{ occupied: string }[]>(
    occupiedSeatsQuery,
    [departureId, now.toISOString()],
  );
  const count = current.adultCount + current.childCount + current.infantCount;

  if (Number(occupied) + count > target.capacity) {
    throw new ConflictException('BOOKING_CAPACITY_EXCEEDED');
  }

  return departureChangePrice(current, target);
}

export async function saveDepartureChange(
  bookings: ReservationRepository,
  manager: EntityManager,
  current: Booking,
  request: ChangeBookingDepartureRequest,
  quote: ReturnType<typeof departureChangePrice>,
  now: Date,
  context: GrpcCallContext,
) {
  const {
    guestAgeRules,
    adultPriceVnd,
    childPriceVnd,
    infantPriceVnd,
    totalVnd,
    departureDate,
  } = quote;

  if (
    current.status === 'confirmed' &&
    totalVnd !== current.totalVnd &&
    !request.reason
  ) {
    throw new BadRequestException('BOOKING_REASON_REQUIRED');
  }

  const cutoff = bookingHoldCutoff(departureDate).getTime();
  const holdExpiresAt =
    current.status === 'pending'
      ? new Date(
          Math.min(Date.parse(current.holdExpiresAt), cutoff),
        ).toISOString()
      : current.holdExpiresAt;

  await manager.query(
    'UPDATE bookings SET departure_id = $2, hold_expires_at = $3, data = data || $4::jsonb WHERE id = $1',
    [
      request.id,
      request.departureId,
      holdExpiresAt,
      JSON.stringify({
        guestAgeRules,
        adultPriceVnd,
        childPriceVnd,
        infantPriceVnd,
        totalVnd,
        ...(request.supportDiscountVnd
          ? {
              discountVnd:
                (current.discountVnd ?? 0) + request.supportDiscountVnd,
              discountReason: [current.discountReason, request.reason]
                .filter(Boolean)
                .join(' · '),
            }
          : {}),
      }),
    ],
  );

  if (
    current.status === 'confirmed' &&
    current.departureId !== request.departureId
  ) {
    await invalidateDepartureAttendance(
      manager,
      current.departureId,
      current.id,
      now,
    );
  }

  const updated = await getBooking(manager, request.id, request.locale);

  if (current.departureOperationStatus === 'cancelled') {
    const event = {
      actorUserId: request.actorUserId,
      at: now.toISOString(),
      choice: 'departure_changed',
      note: [
        updated.departureCode,
        updated.tourTitle,
        updated.departureDate,
        request.reason,
      ]
        .filter(Boolean)
        .join(' · '),
    };

    await setNotificationProcessId(manager, context.processId);
    const target = await capCancellationRefunds(manager, updated);

    const [, count] = await manager.query(
      `UPDATE departure_cancellation_bookings SET progress=$3,refund_target_vnd=$6,refund_confirmed_at=$7, history=history||$4::jsonb
       WHERE departure_id=$1 AND booking_id=$2 AND progress IN ('awaiting_contact','awaiting_response','change_requested')
       AND request_id IS NOT DISTINCT FROM $5::uuid`,
      [
        current.departureId,
        current.id,
        (updated.refundableVnd ?? 0) > 0 ? 'awaiting_refund' : 'resolved',
        JSON.stringify([event]),
        current.customerRequest?.status === 'pending'
          ? current.customerRequest.id
          : null,
        target,
        now,
      ],
    );

    if (count !== 1) {
      throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
    }

    quote.priceDifferenceVnd = totalVnd - (current.retainedVnd ?? 0);
  }

  const historyId = await recordHistory(
    manager,
    'departure_changed',
    request.actorUserId,
    now,
    current,
    { ...updated, reason: request.reason },
  );

  await recordEdit(
    manager,
    'booking.departure',
    request.actorUserId,
    now,
    current,
    updated,
    context.processId,
  );

  await notifyBookingOwner(manager, updated, {
    type: 'BOOKING_DEPARTURE_CHANGED',
    occurredAt: now,
    occurrenceId: historyId,
    data: {
      departureDate: updated.departureDate,
      priceDifferenceVnd: String(quote.priceDifferenceVnd),
    },
    actorUserId: request.actorUserId,
    processId: context.processId,
  });

  await enqueueBookingEmail(
    manager,
    updated,
    `departure-changed:${historyId}`,
    (locale) =>
      bookingDepartureChangedEmail(updated, quote.priceDifferenceVnd, locale),
    context.processId,
  );

  return bookings.applyBookingLimits(
    manager,
    current,
    updated,
    context,
    request.actorUserId,
  );
}

export function changeBookingDeparture(
  bookings: ReservationRepository,
  request: ChangeBookingDepartureRequest,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_UPDATE_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      const replacement = departureOperationStatus === 'cancelled';
      const support = request.supportDiscountVnd ?? 0;

      if (
        replacement
          ? current.status !== 'confirmed' ||
            current.customerRequest?.status === 'pending' ||
            current.departureId !== request.sourceDepartureId
          : departureOperationStatus === 'completed' ||
            departureOperationStatus === 'departed' ||
            !isBookingEditable(current, now) ||
            (request.sourceDepartureId !== undefined &&
              request.sourceDepartureId !== current.departureId) ||
            support
      ) {
        return undefined;
      }
      if (current.departureId === request.departureId) {
        return current;
      }

      const quote = await quoteDepartureChange(
        manager,
        current,
        request.departureId,
        now,
      );

      if (replacement) {
        if (
          !Number.isSafeInteger(support) ||
          support < 0 ||
          support > quote.totalVnd
        ) {
          throw new BadRequestException('BOOKING_ADJUSTMENT_INVALID');
        }
        if (support && !request.reason) {
          throw new BadRequestException('BOOKING_REASON_REQUIRED');
        }

        quote.totalVnd -= support;

        if (
          quote.totalVnd !== request.expectedTotalVnd ||
          quote.departureDate !== request.expectedDepartureDate
        ) {
          throw new ConflictException('BOOKING_DEPARTURE_PRICE_CHANGED');
        }
      }

      return saveDepartureChange(
        bookings,
        manager,
        current,
        request,
        quote,
        now,
        context,
      );
    },
    [request.departureId],
  );
}
