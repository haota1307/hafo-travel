import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type {
  Booking,
  CreateBookingPaymentRequest,
  PaymentBookingOption,
  TourRevenue,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  BookingReceiptTotal,
  ReviseBookingCollectionsRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import { getProcessId } from '@common/utils/string.util';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';

import { getBooking } from '@booking/reservation/repositories/booking-query';

export async function hasBookingCollections(
  manager: EntityManager,
  bookingId: string,
) {
  const [collection] = await manager.query<{ id: string }[]>(
    'SELECT id FROM booking_collections WHERE booking_id = $1 LIMIT 1',
    [bookingId],
  );

  return Boolean(collection);
}

export async function enqueuePaymentRevision(
  manager: EntityManager,
  request: ReviseBookingCollectionsRequest,
  processId = getProcessId(),
) {
  await manager.query(
    `INSERT INTO booking_payment_revisions (booking_id, request, process_id)
     SELECT $1, $2, $3 WHERE EXISTS (SELECT 1 FROM booking_collections WHERE booking_id = $1)`,
    [request.referenceId, JSON.stringify(request), processId],
  );
}

type PaymentRevision = {
  id: string;
  request: ReviseBookingCollectionsRequest;
  processId: string;
};

@Injectable()
export class BookingPaymentRepository {
  constructor(private readonly database: DataSource) {}

  async pendingRevisions(id?: string) {
    return this.database.query<{ bookingId: string }[]>(
      `SELECT booking_id AS "bookingId" FROM booking_payment_revisions
       WHERE ($1::uuid IS NULL OR booking_id = $1) GROUP BY booking_id ORDER BY min(id) LIMIT 100`,
      [id],
    );
  }

  deliverRevisions(
    id: string,
    deliver: (revision: PaymentRevision) => Promise<void>,
  ) {
    return this.database.transaction(async (manager) => {
      const rows = await manager.query<PaymentRevision[]>(
        `SELECT id, request, process_id AS "processId" FROM booking_payment_revisions
         WHERE booking_id = $1 ORDER BY id FOR UPDATE`,
        [id],
      );

      for (const row of rows) {
        await deliver(row);
        await manager.query(
          'DELETE FROM booking_payment_revisions WHERE id = $1',
          [row.id],
        );
      }
    });
  }

  async tourRevenue(
    locale: string,
    totals: BookingReceiptTotal[],
  ): Promise<TourRevenue[]> {
    const rows = await this.database.query<
      (Omit<TourRevenue, 'amount'> & { amount: string })[]
    >(
      `WITH ranked AS (
         SELECT departure.tour_id, SUM(receipt.amount) AS amount
         FROM jsonb_to_recordset($1::jsonb) AS receipt("bookingId" uuid, amount bigint)
         JOIN bookings booking ON booking.id = receipt."bookingId"
         JOIN departures departure ON departure.id = booking.departure_id
         GROUP BY departure.tour_id
         ORDER BY amount DESC, departure.tour_id LIMIT 5
       )
       SELECT tour.id, ranked.amount,
         COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug) AS title,
         COALESCE(localized.draft_page->'coverImage'->>'url', vi.draft_page->'coverImage'->>'url', '') AS image
       FROM ranked JOIN tours tour ON tour.id = ranked.tour_id
       LEFT JOIN tour_locales localized ON localized.tour_id = tour.id AND localized.locale = $2
       LEFT JOIN tour_locales vi ON vi.tour_id = tour.id AND vi.locale = 'vi'
       ORDER BY ranked.amount DESC, tour.id`,
      [JSON.stringify(totals), locale],
    );

    return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
  }

  async options(search: string, now: Date) {
    const items = await this.database.query<PaymentBookingOption[]>(
      `SELECT id, code, name FROM (
        SELECT id, code_number, 'DT-' || lpad(code_number::text, greatest(3, length(code_number::text)), '0') AS code,
          data->>'name' AS name, data->>'email' AS email, data->>'phoneNumber' AS phone
        FROM bookings
        WHERE (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > $1))
          AND (data->>'totalVnd')::bigint > 0
      ) choices
      WHERE $2 = '' OR strpos(lower(code), lower($2)) > 0 OR strpos(lower(name), lower($2)) > 0
        OR strpos(lower(email), lower($2)) > 0 OR strpos(phone, $2) > 0
      ORDER BY code_number DESC LIMIT 30`,
      [now, search],
    );

    return { items };
  }

  get(id: string) {
    return getBooking(this.database.manager, id, 'vi');
  }

  private async collection(
    manager: EntityManager,
    request: CreateBookingPaymentRequest,
  ) {
    const { actorUserId, idempotencyKey, bookingId, amount } = request;
    const fingerprint = fingerprintCreateInput(request);
    const [row] = await manager.query<{ id: string; fingerprint: string }[]>(
      `INSERT INTO booking_collections (id, booking_id, amount, payment_type, created_by, idempotency_key, fingerprint)
        SELECT $1, id, $3, $7, $4, $5, $6 FROM bookings WHERE id = $2
        ON CONFLICT (created_by, idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
        RETURNING id, fingerprint`,
      [
        randomUUID(),
        bookingId,
        amount,
        actorUserId,
        idempotencyKey,
        fingerprint,
        request.paymentType ?? 'full',
      ],
    );

    if (!row) {
      throw new NotFoundException('Booking not found');
    }
    if (row.fingerprint !== fingerprint) {
      throw new ConflictException(IDEMPOTENCY_CONFLICT);
    }

    return row.id;
  }

  locked<T>(
    request: CreateBookingPaymentRequest,
    existingId: string | undefined,
    collect: (booking: Booking, collectionId: string) => Promise<T>,
  ) {
    const id = request.bookingId;

    return this.database.transaction(async (manager) => {
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        id,
      ]);

      const [revision] = await manager.query<{ id: string }[]>(
        'SELECT id FROM booking_payment_revisions WHERE booking_id = $1 LIMIT 1',
        [id],
      );

      if (revision) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      const booking = await getBooking(manager, id, 'vi');
      const collectionId =
        existingId ?? (await this.collection(manager, request));

      return collect(booking, collectionId);
    });
  }
}
