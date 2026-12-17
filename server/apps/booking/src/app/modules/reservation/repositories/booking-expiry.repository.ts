import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import { getProcessId } from '@common/utils/string.util';

import { recordBookingAudit } from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import { recordHistory } from '@booking/reservation/repositories/booking-history.repository';
import { getBooking } from '@booking/reservation/repositories/booking-query';

@Injectable()
export class BookingExpiryRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async expire() {
    const trips = await this.dataSource.query<{ id: string }[]>(
      `SELECT DISTINCT departure_id AS id FROM bookings WHERE status = 'pending' AND hold_expires_at <= $1 ORDER BY departure_id`,
      [this.clock.now().toISOString()],
    );

    for (const trip of trips) {
      await this.dataSource.transaction(async (manager) => {
        await manager.query(
          'SELECT id FROM departures WHERE id = $1 FOR UPDATE',
          [trip.id],
        );

        const now = this.clock.now();
        const bookings = await manager.query<{ id: string }[]>(
          `SELECT id FROM bookings WHERE departure_id = $1 AND status = 'pending' AND hold_expires_at <= $2 ORDER BY id FOR UPDATE`,
          [trip.id, now.toISOString()],
        );

        for (const booking of bookings) {
          const current = await getBooking(manager, booking.id, 'vi');

          await this.expireBooking(manager, current, now);
        }
      });
    }
  }

  async expireBooking(manager: EntityManager, current: Booking, now: Date) {
    await manager.query(
      `UPDATE bookings SET status = 'cancelled', data = data || '{"cancellationReason":"hold_expired"}'::jsonb WHERE id = $1`,
      [current.id],
    );

    const saved: Booking = {
      ...current,
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    };

    await recordHistory(manager, 'expired', 'system', now, current, saved);

    await recordBookingAudit(
      manager,
      { actor: { type: 'system' }, occurredAt: now, processId: getProcessId() },
      'booking.expire',
      { id: current.id, code: current.code },
      [
        { name: 'status', before: current.status, after: saved.status },
        { name: 'cancellationReason', after: saved.cancellationReason },
      ],
    );
  }
}
