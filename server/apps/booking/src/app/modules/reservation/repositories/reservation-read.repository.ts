import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { GrpcCallContext } from '@common/utils/rpc.util';
import type { BookingSortField } from '@common/constants/booking.constants';
import type {
  Booking,
  BookingDuplicateRequest,
  BookingListQuery,
  BookingFilterDeparture,
} from '@common/interfaces/grpc/booking/v1/booking';

import { BookingClock } from '@booking/common/booking-clock';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { listBookingHistory } from '@booking/reservation/repositories/booking-history.repository';
import {
  bookingSelect,
  departureSelect,
  getBooking,
  joins,
  mapDeparture,
  paymentStatus,
  title,
  type DepartureRow,
} from '@booking/reservation/repositories/booking-query';

const bookingSortColumns = {
  code: 'booking.code_number',
  name: "lower(booking.data->>'name')",
  tourTitle: `lower(${title})`,
  departureDate: 'departure.departure_date',
  guests:
    '(booking.adult_count::bigint + booking.child_count + booking.infant_count)',
  totalVnd: "(booking.data->>'totalVnd')::bigint",
  status: 'booking.status',
  paymentStatus,
  createdAt: 'booking.created_at',
  holdExpiresAt: 'booking.hold_expires_at',
  createdBy: 'booking.created_by',
} satisfies Record<BookingSortField, string>;

type BookingListOptions = Omit<BookingListQuery, 'sortBy' | 'sortOrder'> & {
  sortBy?: BookingSortField;
  descending: boolean;
};

@Injectable()
export class ReservationReadRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly expiry: BookingExpiryRepository,
  ) {}

  async list(
    {
      locale,
      page = 1,
      limit = 10,
      search = '',
      sortBy,
      descending,
      ...filters
    }: BookingListOptions,
    context: GrpcCallContext,
  ) {
    await this.expiry.expire(undefined, context);

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const values: unknown[] = [locale, search];
      const conditions = [
        `($2 = '' OR strpos(lower(booking.data->>'name'), lower($2)) > 0
        OR strpos(lower(COALESCE(booking.data->>'email', '')), lower($2)) > 0
        OR strpos(COALESCE(booking.data->>'phoneNumber', ''), $2) > 0
        OR strpos(lower('DT-' || lpad(booking.code_number::text, greatest(3, length(booking.code_number::text)), '0')), lower($2)) > 0)`,
      ];

      if (filters.status === 'expiring') {
        values.push(this.clock.now().toISOString());
        conditions.push(
          `booking.status = 'pending' AND booking.hold_expires_at > $3::timestamptz AND booking.hold_expires_at < $3::timestamptz + interval '2 hours'`,
        );
      }

      const fields = {
        inquiryId: "booking.data->>'inquiryId' =",
        status: 'booking.status =',
        paymentStatus: `${paymentStatus} =`,
        tourId: 'departure.tour_id =',
        departureId: 'booking.departure_id =',
        createdFrom:
          "(booking.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=",
        createdTo:
          "(booking.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <=",
        departureFrom: 'departure.departure_date >=',
        departureTo: 'departure.departure_date <=',
      };

      for (const [key, expression] of Object.entries(fields)) {
        const value = filters[key as keyof typeof fields];

        if (
          value !== undefined &&
          !(key === 'status' && value === 'expiring')
        ) {
          values.push(value);
          conditions.push(`${expression} $${values.length}`);
        }
      }

      const filter = `WHERE ${conditions.join(' AND ')}`;
      const order = sortBy
        ? `${bookingSortColumns[sortBy]} ${descending ? 'DESC' : 'ASC'}`
        : 'booking.created_at DESC';
      const [{ total }] = await manager.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM (${bookingSelect} ${filter}) matches`,
        values,
      );
      const rows = await manager.query<{ item: Booking }[]>(
        `${bookingSelect} ${filter} ORDER BY ${order}, booking.code_number DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, (page - 1) * limit],
      );
      const filterDepartures = await manager.query<BookingFilterDeparture[]>(
        `SELECT departure.id, 'KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0') AS code,
         departure.tour_id AS "tourId", ${title} AS "tourTitle"
         FROM departures departure ${joins}
         WHERE EXISTS (SELECT 1 FROM bookings WHERE departure_id = departure.id)
         ORDER BY departure.departure_date DESC, departure.code_number DESC`,
        [locale],
      );

      return {
        items: rows.map(({ item }) => item),
        total: Number(total),
        filterDepartures,
      };
    });
  }

  async get(id: string, locale: string, context: GrpcCallContext) {
    await this.expiry.expire(id, context);

    return getBooking(this.dataSource.manager, id, locale);
  }

  async history(id: string, locale: string, context: GrpcCallContext) {
    await this.get(id, locale, context);

    return listBookingHistory(this.dataSource.manager, id);
  }

  async departures(
    locale: string,
    context: GrpcCallContext,
    canConfirm = false,
  ) {
    await this.expiry.expire(undefined, context);

    const now = this.clock.now().toISOString();
    const rows = await this.dataSource.query<DepartureRow[]>(
      `${departureSelect()} WHERE departure.deleted_at IS NULL AND tour.deleted_at IS NULL
       AND departure.status = 'open' AND departure.departure_date >= ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + CASE WHEN $3::boolean THEN 0 ELSE 1 END
       ORDER BY departure.departure_date, departure.code_number`,
      [locale, now, canConfirm],
    );

    return { items: rows.map(mapDeparture) };
  }

  async duplicates(request: BookingDuplicateRequest) {
    const items = await this.dataSource.query<{ id: string; code: string }[]>(
      `SELECT id, 'DT-' || lpad(code_number::text, greatest(3, length(code_number::text)), '0') AS code
       FROM bookings WHERE departure_id = $1
       AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > $4::timestamptz))
       AND (($2 <> '' AND lower(trim(data->>'email')) = lower($2))
         OR ($3 <> '' AND regexp_replace(data->>'phoneNumber', '[^0-9+]', '', 'g') = $3))
       ORDER BY code_number`,
      [
        request.departureId,
        request.email ?? '',
        request.phoneNumber?.replace(/[^0-9+]/g, '') ?? '',
        this.clock.now().toISOString(),
      ],
    );

    return { items };
  }

  async countOptions(id: string, locale: string, context: GrpcCallContext) {
    const booking = await this.get(id, locale, context);
    const [row] = await this.dataSource.query<DepartureRow[]>(
      `${departureSelect()} WHERE departure.id = $3`,
      [locale, this.clock.now().toISOString(), booking.departureId],
    );

    return mapDeparture(row);
  }

  async changeDepartureOptions(
    id: string,
    locale: string,
    context: GrpcCallContext,
  ) {
    const current = await this.get(id, locale, context);
    const options = await this.departures(
      locale,
      context,
      current.status === 'confirmed',
    );

    return {
      items: options.items.filter((item) => item.id !== current.departureId),
    };
  }
}
