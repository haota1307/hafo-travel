import { BadRequestException, ConflictException } from '@nestjs/common';

import type { ChangeBookingDepartureRequest } from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import { occupiedSeatsQuery } from '@booking/common/departure-capacity.expression';
import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingDate,
  bookingHoldCutoff,
  bookingTotal,
  isBookingEditable,
} from '@booking/reservation/domain/booking-policy';
import {
  recordHistory,
  recordEdit,
} from '@booking/reservation/repositories/booking-history.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

export async function changeBookingDeparture(
  bookings: ReservationRepository,
  request: ChangeBookingDepartureRequest,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_UPDATE_UNAVAILABLE',
    async (manager, current, now) => {
      const today = bookingDate(now);

      if (!isBookingEditable(current, now)) {
        return undefined;
      }
      if (current.departureId === request.departureId) {
        return current;
      }

      const [target] = await manager.query<
        {
          tourId: string;
          childMinAge: number;
          adultMinAge: number;
          departureDate: string;
          status: string;
          capacity: number;
          priceVnd: string;
          childPriceVnd: string | null;
          infantPriceVnd: string | null;
          deleted: boolean;
        }[]
      >(
        `SELECT departure.tour_id AS "tourId", to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate", departure.status, departure.capacity,
       COALESCE(tour.child_min_age, 2) AS "childMinAge", COALESCE(tour.adult_min_age, 12) AS "adultMinAge",
       departure.price_vnd AS "priceVnd", departure.child_price_vnd AS "childPriceVnd", departure.infant_price_vnd AS "infantPriceVnd",
       departure.deleted_at IS NOT NULL OR tour.deleted_at IS NOT NULL AS deleted FROM departures departure JOIN tours tour ON tour.id = departure.tour_id WHERE departure.id = $1 FOR SHARE OF tour`,
        [request.departureId],
      );

      if (
        !target ||
        target.deleted ||
        target.status !== 'open' ||
        target.departureDate < today
      ) {
        throw new ConflictException('BOOKING_DEPARTURE_UNAVAILABLE');
      }
      if (current.status === 'pending' && target.departureDate === today) {
        throw new BadRequestException('BOOKING_CONFIRM_REQUIRED');
      }

      const [{ occupied }] = await manager.query<{ occupied: string }[]>(
        occupiedSeatsQuery,
        [request.departureId, now.toISOString()],
      );
      const count =
        current.adultCount + current.childCount + current.infantCount;

      if (Number(occupied) + count > target.capacity) {
        throw new ConflictException('BOOKING_CAPACITY_EXCEEDED');
      }
      if (
        (current.childCount > 0 && target.childPriceVnd === null) ||
        (current.infantCount > 0 && target.infantPriceVnd === null)
      ) {
        throw new BadRequestException('BOOKING_PRICE_UNAVAILABLE');
      }

      const guestAgeRules =
        target.tourId === current.tourId
          ? current.guestAgeRules
          : {
              childMinAge: target.childMinAge,
              adultMinAge: target.adultMinAge,
            };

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

      if (
        current.status === 'confirmed' &&
        totalVnd !== current.totalVnd &&
        !request.reason
      ) {
        throw new BadRequestException('BOOKING_REASON_REQUIRED');
      }

      const cutoff = bookingHoldCutoff(target.departureDate).getTime();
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
          }),
        ],
      );

      const updated = await getBooking(manager, request.id, request.locale);

      await recordHistory(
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

      return bookings.applyBookingLimits(manager, current, updated, context);
    },
    [request.departureId],
  );
}
