import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type {
  BookingOccupancyDeparture,
  BookingOverviewOrder,
  BookingOverviewQuery,
  BookingOverviewTour,
} from '@common/interfaces/grpc/booking/v1/booking';

@Injectable()
export class BookingOverviewRepository {
  constructor(private readonly dataSource: DataSource) {}

  get({ locale, from, to }: BookingOverviewQuery) {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const orders = await manager.query<BookingOverviewOrder[]>(
        `SELECT booking.id, departure.tour_id AS "tourId", booking.departure_id AS "departureId",
         to_char(booking.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
         booking.status, (booking.adult_count + booking.child_count + booking.infant_count) AS "guestCount"
         FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id
         WHERE booking.created_at >= $1::timestamptz AND booking.created_at < $2::timestamptz
         ORDER BY booking.created_at, booking.code_number`,
        [from, to],
      );
      const tourIds = [...new Set(orders.map((order) => order.tourId))];
      const tours = tourIds.length
        ? await manager.query<BookingOverviewTour[]>(
            `SELECT tour.id,
             COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug) AS title,
             COALESCE(localized.draft_page->'coverImage'->>'url', vi.draft_page->'coverImage'->>'url', '') AS image
             FROM tours tour
             LEFT JOIN tour_locales localized ON localized.tour_id = tour.id AND localized.locale = $1
             LEFT JOIN tour_locales vi ON vi.tour_id = tour.id AND vi.locale = 'vi'
             WHERE tour.id = ANY($2::uuid[]) ORDER BY tour.id`,
            [locale, tourIds],
          )
        : [];

      return { orders, tours };
    });
  }

  async getOccupancy({ from, to }: BookingOverviewQuery) {
    const departures = await this.dataSource.query<BookingOccupancyDeparture[]>(
      `SELECT departure.id, to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate",
       departure.capacity,
       COALESCE(SUM(booking.adult_count::bigint + booking.child_count + booking.infant_count), 0)::integer AS "confirmedSeats"
       FROM departures departure
       LEFT JOIN bookings booking ON booking.departure_id = departure.id AND booking.status = 'confirmed'
       WHERE departure.departure_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' >= $1::timestamptz
         AND departure.departure_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' < $2::timestamptz
       GROUP BY departure.id ORDER BY departure.departure_date, departure.id`,
      [from, to],
    );

    return { departures };
  }
}
