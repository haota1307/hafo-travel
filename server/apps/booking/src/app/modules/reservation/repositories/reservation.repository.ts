import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type {
  Booking,
  UpdateBookingContactRequest,
  AdjustBookingPriceRequest,
  CreateBookingRequest,
  ConfirmBookingRequest,
  CancelBookingRequest,
  ExtendBookingHoldRequest,
  UpdateBookingPassengersRequest,
  UpdateBookingCountsRequest,
  ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import { runIdempotentCreate } from '@booking/idempotency/create-idempotency';
import { createBookingData } from '@booking/reservation/domain/booking-creation';
import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingHoldCutoff,
  bookingTotal,
  isBookingEditable,
  isBookingExpired,
} from '@booking/reservation/domain/booking-policy';
import { cancelBooking } from '@booking/reservation/repositories/booking-cancellation';
import { changeBookingDeparture } from '@booking/reservation/repositories/booking-change-departure';
import { updateBookingCounts } from '@booking/reservation/repositories/booking-counts';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import {
  recordHistory,
  recordEdit,
} from '@booking/reservation/repositories/booking-history.repository';
import {
  departureSelect,
  getBooking,
  mapDeparture,
  type DepartureRow,
} from '@booking/reservation/repositories/booking-query';

@Injectable()
export class ReservationRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly expiry: BookingExpiryRepository,
  ) {}

  async updateContact(
    request: UpdateBookingContactRequest,
    processId?: string,
  ) {
    return this.withLockedBooking(
      request,
      'BOOKING_CONTACT_UNAVAILABLE',
      async (manager, current, now) => {
        if (!isBookingEditable(current, now)) {
          return undefined;
        }

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [
            request.id,
            JSON.stringify({
              name: request.name,
              email: request.email ?? null,
              phoneNumber: request.phoneNumber ?? null,
              note: request.note,
            }),
          ],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'contact_updated',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordEdit(
          manager,
          'booking.contact',
          request.actorUserId,
          now,
          current,
          updated,
          processId,
        );

        return updated;
      },
    );
  }

  create(request: CreateBookingRequest, processId?: string) {
    return this.dataSource.transaction((manager) =>
      runIdempotentCreate(
        manager,
        {
          operation: 'booking.create',
          actorId: request.actorUserId,
          key: request.idempotencyKey,
        },
        request,
        (transaction) => this.write(transaction, request, processId),
      ),
    );
  }

  changeDeparture(request: ChangeBookingDepartureRequest, processId?: string) {
    return changeBookingDeparture(this, request, processId);
  }

  updateCounts(request: UpdateBookingCountsRequest, processId?: string) {
    return updateBookingCounts(this, request, processId);
  }

  async adjustPrice(request: AdjustBookingPriceRequest, processId?: string) {
    return this.withLockedBooking(
      request,
      'BOOKING_ADJUSTMENT_UNAVAILABLE',
      async (manager, current, now) => {
        if (!isBookingEditable(current, now)) {
          return undefined;
        }

        const totalVnd = bookingTotal({ ...current, ...request });

        if (
          ((current.discountVnd ?? 0) !== (request.discountVnd ?? 0) &&
            !request.discountReason) ||
          ((current.surchargeVnd ?? 0) !== (request.surchargeVnd ?? 0) &&
            !request.surchargeReason)
        ) {
          throw new BadRequestException('BOOKING_ADJUSTMENT_INVALID');
        }

        const data = {
          discountVnd: request.discountVnd ?? 0,
          surchargeVnd: request.surchargeVnd ?? 0,
          discountReason: request.discountReason ?? '',
          surchargeReason: request.surchargeReason ?? '',
          totalVnd,
        };

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [request.id, JSON.stringify(data)],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'price_adjusted',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordEdit(
          manager,
          'booking.price',
          request.actorUserId,
          now,
          current,
          updated,
          processId,
        );

        return updated;
      },
    );
  }

  cancel(request: CancelBookingRequest, processId?: string) {
    return cancelBooking(this, request, processId);
  }

  async confirm(request: ConfirmBookingRequest, processId?: string) {
    return this.withLockedBooking(
      request,
      'BOOKING_CONFIRM_UNAVAILABLE',
      async (manager, current, now) => {
        if (current.status !== 'pending' || !isBookingEditable(current, now)) {
          return undefined;
        }

        await manager.query(
          `UPDATE bookings SET status = 'confirmed', data = data || $2::jsonb WHERE id = $1`,
          [
            request.id,
            JSON.stringify({
              confirmedBy: request.actorUserId,
              confirmedAt: now.toISOString(),
              confirmationNote: request.note ?? '',
            }),
          ],
        );

        const saved = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'confirmed',
          request.actorUserId,
          now,
          current,
          saved,
        );

        await recordBookingAudit(
          manager,
          staffBookingAudit(request.actorUserId, now, processId),
          'booking.confirm',
          { id: saved.id, code: saved.code },
          [{ name: 'status', before: current.status, after: saved.status }],
        );

        return saved;
      },
    );
  }

  async extendHold(request: ExtendBookingHoldRequest, processId?: string) {
    return this.withLockedBooking(
      request,
      'BOOKING_HOLD_UNAVAILABLE',
      async (manager, current, now) => {
        if (current.status !== 'pending') {
          return undefined;
        }

        const hold = new Date(request.holdExpiresAt);
        const cutoff = bookingHoldCutoff(current.departureDate);

        if (
          !Number.isFinite(hold.getTime()) ||
          hold <= new Date(current.holdExpiresAt) ||
          hold > cutoff
        ) {
          throw new BadRequestException('BOOKING_HOLD_INVALID');
        }

        await manager.query(
          'UPDATE bookings SET hold_expires_at = $2 WHERE id = $1',
          [request.id, hold.toISOString()],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'hold_extended',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordBookingAudit(
          manager,
          staffBookingAudit(request.actorUserId, now, processId),
          'booking.extendHold',
          { id: updated.id, code: updated.code },
          [
            {
              name: 'holdExpiresAt',
              before: current.holdExpiresAt,
              after: updated.holdExpiresAt,
            },
          ],
        );

        return updated;
      },
    );
  }

  async withLockedBooking(
    request: { id: string; locale: string },
    unavailable: string,
    write: (
      manager: EntityManager,
      current: Booking,
      now: Date,
    ) => Promise<Booking | undefined>,
    departureIds: string[] = [],
  ) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const before = await getBooking(manager, request.id, request.locale);

      await manager.query(
        'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [[before.departureId, ...departureIds]],
      );
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        request.id,
      ]);

      const current = await getBooking(manager, request.id, request.locale);
      const now = this.clock.now();

      if (current.departureId !== before.departureId) {
        throw new ConflictException(unavailable);
      }
      if (isBookingExpired(current, now)) {
        await this.expiry.expireBooking(manager, current, now);

        return undefined;
      }

      return write(manager, current, now);
    });

    if (!saved) {
      throw new ConflictException(unavailable);
    }

    return saved;
  }

  async updatePassengers(
    request: UpdateBookingPassengersRequest,
    processId?: string,
  ) {
    return this.withLockedBooking(
      request,
      'BOOKING_UPDATE_UNAVAILABLE',
      async (manager, current, now) => {
        if (!isBookingEditable(current, now)) {
          throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
        }

        const passengers = validateBookingPassengers(
          request.passengers,
          current,
        );

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [request.id, JSON.stringify({ passengers })],
        );

        const saved = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'passengers_updated',
          request.actorUserId,
          now,
          current,
          saved,
        );

        await recordEdit(
          manager,
          'booking.passengers',
          request.actorUserId,
          now,
          current,
          saved,
          processId,
        );

        return saved;
      },
    );
  }

  private async write(
    manager: EntityManager,
    request: CreateBookingRequest,
    processId?: string,
  ) {
    let inquiryStatus: string | undefined;

    if (request.inquiryId) {
      const [inquiry] = await manager.query<{ status: string }[]>(
        'SELECT status FROM inquiries WHERE id = $1 AND deleted_at IS NULL FOR UPDATE',
        [request.inquiryId],
      );

      if (!inquiry) {
        throw new NotFoundException('BOOKING_INQUIRY_UNAVAILABLE');
      }

      inquiryStatus = inquiry.status;
    }

    await manager.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      request.departureId,
    ]);
    const now = this.clock.now();
    const [row] = await manager.query<DepartureRow[]>(
      `${departureSelect()} WHERE departure.id = $3 AND departure.deleted_at IS NULL FOR SHARE OF tour`,
      [request.locale, now.toISOString(), request.departureId],
    );
    const { data, holdExpiresAt, status } = createBookingData(
      row
        ? {
            ...mapDeparture(row),
            status: row.status,
            tourDeleted: row.tourDeleted,
          }
        : undefined,
      request,
      now,
    );
    const { adultCount, childCount, infantCount } = request;
    const id = randomUUID();

    await manager.query(
      `INSERT INTO bookings (id, departure_id, adult_count, child_count, infant_count, status, hold_expires_at, data, created_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $10, $6, $7::jsonb, $8, $9)`,
      [
        id,
        request.departureId,
        adultCount,
        childCount,
        infantCount,
        holdExpiresAt,
        JSON.stringify(data),
        now.toISOString(),
        request.actorUserId,
        status,
      ],
    );
    const saved = await getBooking(manager, id, request.locale);

    await recordHistory(
      manager,
      'created',
      request.actorUserId,
      now,
      null,
      saved,
    );

    const context = staffBookingAudit(request.actorUserId, now, processId);

    await recordBookingAudit(
      manager,
      context,
      'booking.create',
      { id, code: saved.code },
      [{ name: 'status', after: status }],
    );

    if (request.inquiryId && inquiryStatus && inquiryStatus !== 'closed') {
      await manager.query(
        "UPDATE inquiries SET status = 'closed' WHERE id = $1",
        [request.inquiryId],
      );
      await recordBookingAudit(
        manager,
        context,
        'inquiry.update',
        { id: request.inquiryId },
        [{ name: 'status', before: inquiryStatus, after: 'closed' }],
      );
    }

    return saved;
  }
}
