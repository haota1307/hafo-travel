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
  CustomerBookingPaymentSummary,
  PaymentBookingOption,
  TourRevenue,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  BookingReceiptTotal,
  ReviseBookingCollectionsRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import type { RefundChangedDto } from '@common/interfaces/kafka/payment-events.dto';
import { getProcessId } from '@common/utils/string.util';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';

import {
  bookingCode,
  bookingRefundBalance,
  getBookingWithDepartureOperation,
  getBooking,
  hasUnverifiedTransfer,
  joins,
  remainingVnd,
} from '@booking/reservation/repositories/booking-query';
import { hasPendingCustomerRequest } from '@booking/reservation/repositories/booking-customer-request-query';

export async function capCancellationRefunds(
  manager: EntityManager,
  booking: Booking,
) {
  const target = Math.max(
    0,
    booking.paidVnd - (booking.status === 'cancelled' ? 0 : booking.totalVnd),
  );

  await manager.query(
    `UPDATE departure_cancellation_bookings SET refund_target_vnd=$2,
      progress=CASE WHEN $2::bigint > $3 THEN 'awaiting_refund' ELSE 'resolved' END
     WHERE booking_id=$1 AND refund_target_vnd>$2`,
    [booking.id, target, booking.refundedVnd ?? 0],
  );

  return target;
}

export async function applyBookingRefund(
  transaction: EntityManager,
  {
    refundId,
    bookingId,
    amount,
    voided,
    code,
    method,
    occurredAt,
  }: RefundChangedDto,
) {
  await transaction.query(
    `INSERT INTO booking_refunds (refund_id, booking_id, amount, voided, code, method, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (refund_id) DO UPDATE SET
       voided = EXCLUDED.voided,
       code = coalesce(booking_refunds.code, EXCLUDED.code),
       method = coalesce(booking_refunds.method, EXCLUDED.method),
       occurred_at = coalesce(booking_refunds.occurred_at, EXCLUDED.occurred_at)
     WHERE NOT booking_refunds.voided AND (EXCLUDED.voided OR (
       booking_refunds.code IS NULL AND EXCLUDED.code IS NOT NULL
     ))`,
    [refundId, bookingId, amount, voided, code, method, occurredAt],
  );

  await transaction.query(
    `UPDATE departure_cancellation_bookings SET progress=CASE
      WHEN refund_target_vnd > (SELECT coalesce(sum(amount),0) FROM booking_refunds WHERE booking_id=$1 AND NOT voided)
      THEN 'awaiting_refund' ELSE 'resolved' END
     WHERE booking_id=$1 AND refund_target_vnd IS NOT NULL`,
    [bookingId],
  );
}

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

export type AdjustmentStep = {
  commandKey: string;
  signalToken: string;
  result?: unknown;
};

export async function enqueuePaymentRevision(
  manager: EntityManager,
  request: ReviseBookingCollectionsRequest,
  processId = getProcessId(),
  step?: AdjustmentStep,
) {
  await manager.query('SELECT id FROM bookings WHERE id=$1 FOR UPDATE', [
    request.referenceId,
  ]);
  const [row] = await manager.query<{ status: string }[]>(
    `INSERT INTO payment_adjustment_outbox (
        booking_id, sequence, request, process_id, command_key, signal_token, step_result
      )
      SELECT $1, coalesce((
        SELECT max(sequence) FROM payment_adjustment_outbox WHERE booking_id = $1
      ), 0) + 1, $2, $3, $4, $5, $6
      WHERE $4::text IS NOT NULL OR EXISTS (
        SELECT 1 FROM booking_collections
        WHERE booking_id = $1 AND cancelled_departure_id IS NULL
      )
      ON CONFLICT (command_key) DO UPDATE SET signal_token = excluded.signal_token,
        next_attempt_at = CASE WHEN payment_adjustment_outbox.status <> 'synced' THEN now() END
      RETURNING status`,
    [
      request.referenceId,
      request,
      processId,
      step?.commandKey,
      step?.signalToken,
      step?.result,
    ],
  );

  return row?.status === 'synced';
}

export type BookingPaymentIssue = Omit<
  CreateBookingPaymentRequest,
  'amount'
> & {
  amount?: number;
};

@Injectable()
export class BookingPaymentRepository {
  constructor(private readonly database: DataSource) {}

  hasCollections(id: string) {
    return hasBookingCollections(this.database.manager, id);
  }

  adjust(
    request: ReviseBookingCollectionsRequest,
    step: AdjustmentStep,
    processId?: string,
  ) {
    return this.database.transaction((manager) =>
      enqueuePaymentRevision(manager, request, processId, step),
    );
  }

  async departureChangeLimits(bookingId: string, runId: string) {
    const [limits] = await this.database.query<
      { totalVnd: number; holdExpiresAt: Date | null }[]
    >(
      `SELECT (booking.data->>'totalVnd')::float8 AS "totalVnd",
              CASE WHEN booking.status='pending' THEN booking.hold_expires_at END AS "holdExpiresAt"
         FROM bookings booking JOIN departures departure ON departure.id=booking.departure_id
        WHERE booking.id=$1 AND booking.departure_change_run_id=$2
          AND booking.status <> 'cancelled' AND departure.operation_status <> 'cancelled'`,
      [bookingId, runId],
    );

    return limits;
  }

  async finishDepartureChange(bookingId: string, runId: string) {
    await this.database.query(
      'UPDATE bookings SET departure_change_run_id=NULL WHERE id=$1 AND departure_change_run_id=$2',
      [bookingId, runId],
    );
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
        SELECT id, code_number, ${bookingCode} AS code,
          data->>'name' AS name, data->>'email' AS email, data->>'phoneNumber' AS phone
        FROM bookings booking
        WHERE (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > $1))
          AND (data->>'totalVnd')::bigint > 0
          AND NOT EXISTS (SELECT 1 FROM departures WHERE id=booking.departure_id AND operation_status='cancelled')
      ) choices
      WHERE $2 = '' OR strpos(lower(code), lower($2)) > 0 OR strpos(lower(name), lower($2)) > 0
        OR strpos(lower(email), lower($2)) > 0 OR strpos(phone, $2) > 0
      ORDER BY code_number DESC LIMIT 30`,
      [now, search],
    );

    return { items };
  }

  async withRefundTerms<T>(
    id: string,
    record: (
      booking: Booking,
      acceptedPaymentIds: string[],
      adjustmentSequence: number,
    ) => Promise<T>,
  ) {
    return this.database.transaction(async (manager) => {
      await manager.query(
        "SELECT pg_advisory_xact_lock_shared(hashtextextended('booking-price:' || $1::uuid::text, 0))",
        [id],
      );
      const booking = await getBooking(manager, id, 'vi');
      const [{ sequence }] = await manager.query<{ sequence: number }[]>(
        'SELECT coalesce(max(sequence),0) AS sequence FROM payment_adjustment_outbox WHERE booking_id=$1',
        [id],
      );
      const receipts = await manager.query<{ payment_id: string }[]>(
        `SELECT receipt.payment_id FROM booking_collections collection
         JOIN booking_receipts receipt ON receipt.collection_id=collection.id
         WHERE collection.booking_id=$1 AND NOT receipt.voided`,
        [id],
      );

      return record(
        booking,
        receipts.map(({ payment_id }) => payment_id),
        sequence,
      );
    });
  }

  async get(id: string) {
    const { item, updatingFare } = await getBookingWithDepartureOperation(
      this.database.manager,
      id,
      'vi',
    );

    return { ...item, updatingFare };
  }

  async getCustomer(
    id: string,
    customerUserId: string,
    locale: string,
    paymentId?: string,
  ) {
    const [row] = await this.database.query<
      {
        booking: CustomerBookingPaymentSummary;
        checkoutPaymentChoice: string | null;
        departureChangeRunId: string | null;
        checkoutRunId: string | null;
        adjusting: boolean;
        intervention: boolean;
        unverifiedTransfer: boolean;
        received: boolean;
        cancelledDeparture: boolean;
        paymentBlocked: boolean;
      }[]
    >(
      `SELECT jsonb_build_object(
        'id', booking.id,
        'code', ${bookingCode},
        'status', booking.status,
        'tourTitle', COALESCE(NULLIF(localized.published_page->>'title', ''), NULLIF(vi.published_page->>'title', ''), tour.slug),
        'departureDate', to_char(departure.departure_date, 'YYYY-MM-DD'),
        'totalVnd', (booking.data->>'totalVnd')::bigint,
        'remainingVnd', ${remainingVnd},
        'holdExpiresAt', to_char(booking.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ) AS booking, booking.checkout_payment_choice AS "checkoutPaymentChoice",
        ${hasUnverifiedTransfer} AS "unverifiedTransfer",
        EXISTS(SELECT 1 FROM payment_adjustment_outbox WHERE booking_id=booking.id AND status<>'synced') AS adjusting,
        EXISTS (SELECT 1 FROM payment_adjustment_outbox WHERE booking_id=booking.id AND status='requires_intervention') AS intervention,
        booking.departure_change_run_id AS "departureChangeRunId",
        booking.checkout_run_id AS "checkoutRunId",
        departure.operation_status='cancelled' AS "cancelledDeparture", receipts.received,
        (booking.departure_change_run_id IS NOT NULL OR ${hasPendingCustomerRequest}) AS "paymentBlocked"
      FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
      CROSS JOIN LATERAL (
        SELECT COALESCE(sum(collection.amount), 0) AS paid,
          COALESCE(bool_or(receipt.payment_id = $4::uuid), false) AS received
        FROM booking_collections collection JOIN booking_receipts receipt ON receipt.collection_id = collection.id
        WHERE collection.booking_id = booking.id AND NOT receipt.voided
      ) receipts
      ${bookingRefundBalance}
      WHERE booking.id = $2 AND booking.data->>'customerUserId' = $3`,
      [locale, id, customerUserId, paymentId],
    );

    if (!row) {
      throw new NotFoundException('Booking not found');
    }

    return { ...row, paymentBlocked: row.paymentBlocked || row.adjusting };
  }

  private async collection(
    manager: EntityManager,
    request: CreateBookingPaymentRequest,
    customerUserId?: string,
    switchDepositPaymentId?: string,
  ) {
    const { actorUserId, idempotencyKey, bookingId, amount } = request;
    const fingerprint = fingerprintCreateInput({
      ...request,
      customerUserId,
      switchDepositPaymentId,
    });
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

  async checkoutCollection(id: string) {
    const [collection] = await this.database.query<{ id: string }[]>(
      `SELECT id FROM booking_collections
       WHERE booking_id = $1 AND idempotency_key = $1`,
      [id],
    );

    return collection?.id;
  }

  prepareQr(
    request: BookingPaymentIssue,
    existingId?: string,
    customerUserId?: string,
    switchDepositPaymentId?: string,
  ) {
    return this.locked(
      request,
      existingId,
      (order, collectionId, amount, adjustmentSequence) => ({
        order,
        collectionId,
        amount,
        adjustmentSequence,
      }),
      customerUserId,
      switchDepositPaymentId,
    );
  }

  locked<T>(
    request: BookingPaymentIssue,
    existingId: string | undefined,
    collect: (
      booking: Booking,
      collectionId: string,
      amount: number,
      adjustmentSequence: number,
    ) => T | Promise<T>,
    customerUserId?: string,
    switchDepositPaymentId?: string,
  ) {
    const id = request.bookingId;

    return this.database.transaction(async (manager) => {
      const [owned] = await manager.query<
        { id: string; departureChangeRunId: string | null }[]
      >(
        `SELECT id, departure_change_run_id AS "departureChangeRunId" FROM bookings WHERE id = $1
         AND ($2::text IS NULL OR data->>'customerUserId' = $2) FOR UPDATE`,
        [id, customerUserId],
      );

      if (!owned) {
        throw new NotFoundException('Booking not found');
      }

      const [revision] = await manager.query<
        { sequence: number; pending: boolean }[]
      >(
        `SELECT coalesce(max(sequence),0) AS sequence, bool_or(status <> 'synced') AS pending
          FROM payment_adjustment_outbox WHERE booking_id=$1`,
        [id],
      );

      if (revision.pending || owned.departureChangeRunId) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      const booking = await getBooking(manager, id, 'vi');

      if (
        booking.status === 'cancelled' ||
        booking.departureOperationStatus === 'cancelled' ||
        (customerUserId !== undefined &&
          booking.customerRequest?.status === 'pending')
      ) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      let amount = request.amount;

      if (amount === undefined) {
        const [previous] = await manager.query<{ amount: string }[]>(
          `SELECT amount FROM booking_collections
           WHERE booking_id = $1 AND created_by = $2 AND idempotency_key = $3`,
          [id, request.actorUserId, request.idempotencyKey],
        );
        amount = previous ? Number(previous.amount) : booking.remainingVnd;
      }

      if (amount <= 0) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      const collectionId =
        existingId ??
        (await this.collection(
          manager,
          { ...request, amount },
          customerUserId,
          switchDepositPaymentId,
        ));

      return collect(booking, collectionId, amount, revision.sequence);
    });
  }
}
