import { BadRequestException, ConflictException } from '@nestjs/common';

import type { UpdateBookingCountsRequest } from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import { invalidateDepartureAttendance } from '@booking/departure-operations/repositories/departure-attendance-state';
import { buildDepartureManifestRows } from '@booking/departure-operations/repositories/departure-manifest.repository';
import { occupiedSeatsQuery } from '@booking/common/departure-capacity.expression';
import {
  bookingTotal,
  isBookingEditable,
} from '@booking/reservation/domain/booking-policy';
import {
  recordHistory,
  recordEdit,
} from '@booking/reservation/repositories/booking-history.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';
import type { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';

export async function updateBookingCounts(
  bookings: ReservationRepository,
  request: UpdateBookingCountsRequest,
  context: GrpcCallContext,
) {
  return bookings.withLockedBooking(
    request,
    context,
    'BOOKING_UPDATE_UNAVAILABLE',
    async (manager, current, now, departureOperationStatus) => {
      if (
        departureOperationStatus === 'completed' ||
        departureOperationStatus === 'departed' ||
        !isBookingEditable(current, now)
      ) {
        return undefined;
      }

      const { adultCount, childCount, infantCount } = request;
      const count = adultCount + childCount + infantCount;
      const previousCount =
        current.adultCount + current.childCount + current.infantCount;
      const [departure] = await manager.query<
        {
          status: string;
          capacity: number;
          childPrice: string | null;
          infantPrice: string | null;
          deletedAt: string | null;
        }[]
      >(
        'SELECT status, capacity, child_price_vnd AS "childPrice", infant_price_vnd AS "infantPrice", deleted_at AS "deletedAt" FROM departures WHERE id = $1',
        [current.departureId],
      );

      if (count > previousCount) {
        if (departure.status !== 'open' || departure.deletedAt) {
          throw new ConflictException('BOOKING_DEPARTURE_UNAVAILABLE');
        }

        const [{ occupied }] = await manager.query<{ occupied: string }[]>(
          occupiedSeatsQuery,
          [current.departureId, now.toISOString()],
        );

        if (Number(occupied) + count - previousCount > departure.capacity) {
          throw new ConflictException('BOOKING_CAPACITY_EXCEEDED');
        }
      }

      const childPriceVnd =
        current.childPriceVnd ??
        (childCount > 0 && departure.childPrice !== null
          ? Number(departure.childPrice)
          : undefined);
      const infantPriceVnd =
        current.infantPriceVnd ??
        (infantCount > 0 && departure.infantPrice !== null
          ? Number(departure.infantPrice)
          : undefined);

      if (
        (childCount > 0 && childPriceVnd === undefined) ||
        (infantCount > 0 && infantPriceVnd === undefined)
      ) {
        throw new BadRequestException('BOOKING_PRICE_UNAVAILABLE');
      }

      const counts = {
        adult: adultCount,
        child: childCount,
        infant: infantCount,
      };

      for (const [group, limit] of Object.entries(counts)) {
        if (
          current.passengers.filter((passenger) => passenger.ageGroup === group)
            .length > limit
        ) {
          throw new BadRequestException('BOOKING_PASSENGERS_INVALID');
        }
      }

      const totalVnd = bookingTotal({
        ...current,
        ...request,
        childPriceVnd,
        infantPriceVnd,
      });

      if (
        current.status === 'confirmed' &&
        (count !== previousCount || totalVnd !== current.totalVnd) &&
        !request.reason
      ) {
        throw new BadRequestException('BOOKING_REASON_REQUIRED');
      }
      if (
        adultCount === current.adultCount &&
        childCount === current.childCount &&
        infantCount === current.infantCount
      ) {
        return current;
      }

      await manager.query(
        'UPDATE bookings SET adult_count = $2, child_count = $3, infant_count = $4, data = data || $5::jsonb WHERE id = $1',
        [
          request.id,
          adultCount,
          childCount,
          infantCount,
          JSON.stringify({ childPriceVnd, infantPriceVnd, totalVnd }),
        ],
      );

      const updated = await getBooking(manager, request.id, request.locale);

      if (updated.status === 'confirmed') {
        const retained = buildDepartureManifestRows(updated);
        await invalidateDepartureAttendance(
          manager,
          updated.departureId,
          updated.id,
          now,
          retained.map(({ key }) => key),
        );
      }

      await recordHistory(
        manager,
        'counts_updated',
        request.actorUserId,
        now,
        current,
        { ...updated, reason: request.reason },
      );

      await recordEdit(
        manager,
        'booking.counts',
        request.actorUserId,
        now,
        current,
        updated,
        context.processId,
      );

      return bookings.applyBookingLimits(
        manager,
        current,
        updated,
        context,
        request.actorUserId,
      );
    },
  );
}
