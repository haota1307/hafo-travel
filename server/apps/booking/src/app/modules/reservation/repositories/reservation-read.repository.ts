import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { GrpcCallContext } from '@common/utils/rpc.util';
import type {
  BookingSortField,
  TOUR_REVIEW_SORT_FIELDS,
} from '@common/constants/booking.constants';
import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
import type {
  Booking,
  BookingDuplicateRequest,
  OperationProgress,
  OperationProgressRequest,
  BookingReminderCheck,
  BookingListQuery,
  TourReviewListQuery,
  TourReviewListResponse,
  BookingFilterDeparture,
  CustomerBookingCard,
  CustomerBookingDetail,
  RefundBookingSummary,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';

import { bookingItinerary } from '@booking/catalog/mappers/public-tour.mapper';
import { readBookingAttendance } from '@booking/departure-operations/repositories/departure-attendance-state';
import { BookingClock } from '@booking/common/booking-clock';
import { eligibleMeetingReminders } from '@booking/departure-operations/repositories/automatic-departure-reminder.query';
import { bookingInAppReminderSchedule } from '@booking/reservation/repositories/booking-payment-reminder-query';
import {
  canCustomerEditDetails,
  canCustomerEditPassengers,
  canCustomerRequestCancellation,
  canCustomerRequestDepartureChange,
} from '@booking/reservation/domain/booking-policy';
import {
  bookingRequestHistory,
  customerRequestProjection,
  hasPendingCustomerRequest,
} from '@booking/reservation/repositories/booking-customer-request-query';
import { departureChangePrice } from '@booking/reservation/repositories/booking-change-departure';
import { checkoutRunId } from '@booking/reservation/repositories/booking-checkout';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { listBookingHistory } from '@booking/reservation/repositories/booking-history.repository';
import {
  bookingCode,
  bookingRefundBalance,
  bookingSelect,
  departureSelect,
  getBooking,
  getBookingWithDepartureOperation,
  hasUnverifiedTransfer,
  joins,
  mapDeparture,
  paymentStatus,
  refundStatus,
  remainingVnd,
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

const customerReviewJoins = `
  LEFT JOIN review_eligible_bookings eligible ON eligible.booking_id = booking.id
  LEFT JOIN tour_reviews review ON review.departure_id = departure.id
    AND review.customer_user_id = booking.data->>'customerUserId'`;

const canReview = 'eligible.booking_id IS NOT NULL AND review.id IS NULL';

const customerTripPhase = `CASE WHEN booking.status = 'confirmed' THEN
  CASE WHEN departure.operation_status = 'gathering' THEN 'gathering'
    WHEN departure.operation_status = 'departed' THEN 'in_progress'
    WHEN departure.operation_status = 'completed' THEN 'completed'
    WHEN departure.operation_status = 'cancelled' THEN NULL
    WHEN departure.operation_revision > 0 OR EXISTS (
      SELECT 1 FROM departure_operation_history WHERE departure_id=departure.id
    ) THEN 'upcoming'
    WHEN trip.today < departure.departure_date THEN 'upcoming'
    WHEN trip.today = departure.departure_date THEN 'in_progress'
    WHEN trip.days ~ '^[1-9][0-9]{0,3}$' THEN
      CASE WHEN trip.today < departure.departure_date + trip.days::integer THEN 'in_progress' ELSE 'completed' END
  END
END`;

@Injectable()
export class ReservationReadRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly expiry: BookingExpiryRepository,
  ) {}

  async retryAdjustment(id: string, step: string, actor: string) {
    const [, count] = await this.dataSource.query<[unknown[], number]>(
      `UPDATE payment_adjustment_outbox SET attempts=0,next_attempt_at=now(),
        status='pending',lease_token=NULL,retry_actor=$3,retry_at=now()
       WHERE id=$1 AND coalesce(split_part(command_key,':',2),'collection')=$2 AND status='requires_intervention'`,
      [id, step, actor],
    );

    if (!count) {
      throw new ConflictException('ADJUSTMENT_NOT_RETRYABLE');
    }

    return { operation: 'adjustment', status: 'pending' };
  }

  async getOperationProgress(
    { scope, id, includeLink }: OperationProgressRequest,
    paymentBookingId?: string,
  ) {
    const items = await this.dataSource.query<OperationProgress[]>(
      `WITH related AS (
        SELECT id, state->>'name' AS name, state->>'status' AS phase,
          state->'references' AS codes, state->'steps' AS steps
        FROM saga_runs
        WHERE CASE $1
          WHEN 'bookings' THEN state->'input'->>'bookingId' = $2 OR state#>>'{input,event,referenceId}' = $2
          WHEN 'payments' THEN state#>>'{input,event,paymentId}' = $2
          WHEN 'refunds' THEN state->'input'->>'refundId' = $2
          WHEN 'departures' THEN state->'input'->>'departureId' = $2
        END
      )
      SELECT CASE name
          WHEN 'BookingCheckoutSaga' THEN CASE WHEN steps @> '[{"name":"awaitConfirmation","status":"succeeded"}]'
            THEN 'closePayment' ELSE 'checkout' END
          WHEN 'BookingDepartureChangeSaga' THEN 'departureChange'
          WHEN 'BookingPaymentSettlementSaga' THEN 'transfer'
          WHEN 'BookingRefundSaga' THEN 'refund'
          WHEN 'DepartureCancellationSaga' THEN 'cancellation'
          WHEN 'DepartureCancellationBookingSaga' THEN 'cancelBooking'
        END AS operation,
        CASE WHEN phase IN ('reconciling','compensation_failed','failed') THEN 'review'
          WHEN phase = 'succeeded' THEN 'completed' ELSE 'syncing' END AS status,
        CASE WHEN $3 THEN id END AS "runId",
        CASE WHEN name = 'DepartureCancellationBookingSaga'
          THEN CASE WHEN $1 = 'departures' THEN codes->>0 ELSE codes->>1 END
        END AS reference
      FROM related
      WHERE (phase NOT IN ('succeeded','failed','compensated')
          OR (name='DepartureCancellationBookingSaga' AND phase='failed')
          OR (name='DepartureCancellationSaga' AND phase='succeeded'))
        AND NOT (name='BookingCheckoutSaga' AND phase='waiting')
      ORDER BY (name='DepartureCancellationSaga') DESC, status, reference, id`,
      [scope, id, includeLink],
    );

    if (scope === 'bookings' || scope === 'sagas' || paymentBookingId) {
      const adjustments = await this.dataSource.query<OperationProgress[]>(
        `SELECT 'adjustment' AS operation,status,
          CASE WHEN $3 AND $1<>'sagas' THEN split_part(command_key,':',1) END AS "runId",
          CASE WHEN status='requires_intervention' THEN id END AS "adjustmentId",
          CASE WHEN status='requires_intervention' THEN coalesce(split_part(command_key,':',2),'collection') END AS step
          FROM payment_adjustment_outbox
          WHERE status<>'synced' AND CASE WHEN $1='sagas' THEN split_part(command_key,':',1)=$2::text ELSE booking_id=$2::text::uuid END
          ORDER BY sequence`,
        [scope, paymentBookingId ?? id, includeLink],
      );

      for (const adjustment of adjustments) {
        const index = items.findIndex(
          (item) => adjustment.runId && item.runId === adjustment.runId,
        );

        if (index >= 0) {
          items.splice(index, 1);
        }

        items.push(adjustment);
      }
    }

    return { items };
  }

  async listTourReviews({
    locale,
    page = 1,
    limit = 10,
    sortBy,
    descending,
    search,
    tourId,
    status,
    rating,
    createdFrom,
    createdTo,
  }: Omit<TourReviewListQuery, 'sortBy' | 'sortOrder'> & {
    sortBy?: (typeof TOUR_REVIEW_SORT_FIELDS)[number];
    descending: boolean;
  }) {
    const sortColumns = {
      rating: 'rating',
      createdAt: '"createdAt"',
      tourTitle: 'lower("tourTitle")',
    };
    const order = sortBy
      ? `${sortColumns[sortBy]} ${descending ? 'DESC' : 'ASC'}, id DESC`
      : '"createdAt" DESC, id DESC';

    const [result] = await this.dataSource.query<TourReviewListResponse[]>(
      `WITH reviews AS (
        SELECT r.id, r.customer_user_id AS "customerUserId", r.rating, r.comment, r.images, r.reply,
          r.created_at AS "createdAt", r.booking_id AS "bookingId", ${bookingCode} AS "bookingCode",
          r.tour_id AS "tourId", ${title} AS "tourTitle",
          r.moderation_history->-1->>'reason' AS "moderationReason",
          COALESCE(r.moderation_status, CASE WHEN visible.id IS NULL THEN 'suspended' ELSE 'public' END) AS status
        FROM tour_reviews r
        JOIN bookings booking ON booking.id = r.booking_id
        JOIN departures departure ON departure.id = r.departure_id
        ${joins}
        LEFT JOIN public_tour_reviews visible ON visible.id = r.id
        WHERE r.deleted_at IS NULL
      ), filtered AS (
        SELECT * FROM reviews
        WHERE ($4::uuid IS NULL OR "tourId" = $4)
          AND ($5::text IS NULL OR status = $5)
          AND ($6::int IS NULL OR rating = $6)
          AND ($7::date IS NULL OR "createdAt" >= $7::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
          AND ($8::date IS NULL OR "createdAt" < ($8::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
          AND ($9 = '' OR strpos(lower(comment), lower($9)) > 0 OR strpos(lower("bookingCode"), lower($9)) > 0)
      )
      SELECT count(*)::int AS total, (
        SELECT jsonb_build_object(
          'total', count(*), 'average', avg(rating),
          'distribution', ARRAY[count(*) FILTER (WHERE rating=1), count(*) FILTER (WHERE rating=2),
            count(*) FILTER (WHERE rating=3), count(*) FILTER (WHERE rating=4), count(*) FILTER (WHERE rating=5)]
        ) FROM filtered WHERE status = 'public'
      ) AS summary, (
        SELECT coalesce(jsonb_agg(item),'[]') FROM (
          SELECT * FROM filtered ORDER BY ${order} LIMIT $2 OFFSET $3
        ) item
      ) AS items, (
        SELECT coalesce(jsonb_agg(t ORDER BY title, id),'[]') FROM (
          SELECT DISTINCT "tourId" AS id, "tourTitle" AS title FROM reviews
        ) t
      ) AS tours FROM filtered`,
      [
        locale,
        limit,
        (page - 1) * limit,
        tourId,
        status,
        rating,
        createdFrom,
        createdTo,
        search,
      ],
    );

    return result;
  }

  listRefundBookingSummaries(bookingIds: string[], locale: string) {
    return this.dataSource.query<RefundBookingSummary[]>(
      `SELECT booking.id AS "bookingId", booking.data->>'name' AS "customerName",
        ${title} AS "tourTitle"
       FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
       WHERE booking.id = ANY($2::uuid[])`,
      [locale, bookingIds],
    );
  }

  searchRefundBookingIds(search: string) {
    const phone = /^[\d+().\s-]+$/.test(search)
      ? search.replace(/\D/g, '')
      : '';

    return this.dataSource.query<{ bookingId: string }[]>(
      `SELECT id AS "bookingId"
       FROM bookings
       WHERE strpos(lower(data->>'name'), lower($1)) > 0
          OR ($2 <> '' AND strpos(regexp_replace(data->>'phoneNumber', '[^0-9]', '', 'g'), $2) > 0)`,
      [search, phone],
    );
  }

  async listCustomerBookings(
    locale: string,
    customerUserId: string,
    context: GrpcCallContext,
  ) {
    await this.expiry.expire(undefined, context, customerUserId);

    const items = await this.dataSource.query<CustomerBookingCard[]>(
      `SELECT booking.id, booking.departure_id AS "departureId",
        ${bookingCode} AS code,
        COALESCE(NULLIF(localized.published_page->>'title', ''), NULLIF(vi.published_page->>'title', ''), tour.slug) AS "tourTitle",
        to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate",
        booking.adult_count + booking.child_count + booking.infant_count AS "guestCount",
        (booking.data->>'totalVnd')::bigint AS "totalVnd",
        booking.status,
        COALESCE(NULLIF(localized.published_page->'coverImage', 'null'::jsonb), localized.published_page->'images'->0,
          NULLIF(vi.published_page->'coverImage', 'null'::jsonb), vi.published_page->'images'->0) AS image,
        ${customerTripPhase} AS "tripPhase",
        ${canReview} AS "canReview"
       FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
       ${customerReviewJoins}
       CROSS JOIN LATERAL (
         SELECT ($3::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
           COALESCE(localized.published_page->>'durationDays', vi.published_page->>'durationDays') AS days
       ) trip
       WHERE booking.data->>'customerUserId' = $2
       ORDER BY booking.created_at DESC, booking.code_number DESC`,
      [locale, customerUserId, this.clock.now().toISOString()],
    );

    return { items };
  }

  async getCustomerBooking(
    id: string,
    locale: string,
    customerUserId: string,
    context: GrpcCallContext,
  ): Promise<CustomerBookingDetail> {
    await this.expiry.expire(id, context, customerUserId);

    const [row] = await this.dataSource.query<
      {
        item: Omit<
          CustomerBookingDetail,
          'itinerary' | 'canEditDetails' | 'canEditPassengers'
        >;
        departureOperationStatus: DepartureOperationStatus;
        page: TourPage | null;
      }[]
    >(
      `SELECT jsonb_strip_nulls(jsonb_build_object(
        'id', booking.id,
        'code', ${bookingCode},
        'tourTitle', COALESCE(NULLIF(trip.page->>'title', ''), tour.slug),
        'departureDate', to_char(departure.departure_date, 'YYYY-MM-DD'),
        'meeting', CASE WHEN departure.operation_status<>'cancelled' THEN departure.meeting_details END,
        'departureCancellation', (SELECT h.details->>'explanation' FROM departure_operation_history h
          JOIN departure_cancellation_bookings c ON c.departure_id=h.departure_id
          WHERE c.booking_id=booking.id AND h.departure_id=departure.id AND h.action='departure_cancelled'),
        'rebookRequired', (SELECT true FROM departure_cancellation_bookings c
          WHERE c.departure_id=departure.id AND c.booking_id=booking.id AND c.outcome='hold_cancelled'),
        'transferNeedsReview', CASE WHEN ${hasUnverifiedTransfer} THEN true END,
        'tripPhase', ${customerTripPhase},
        'canReview', ${canReview},
        'review', CASE WHEN review.booking_id = booking.id AND review.deleted_at IS NULL THEN jsonb_build_object(
          'id', review.id, 'rating', review.rating, 'comment', review.comment, 'images', review.images,
          'status', COALESCE(review.moderation_status, CASE WHEN eligible.booking_id IS NOT NULL THEN 'public' ELSE 'suspended' END),
          'suspended', CASE WHEN eligible.booking_id IS NULL THEN true END,
          'moderationReason', CASE WHEN review.moderation_status IS NOT NULL THEN review.moderation_history->-1->>'reason' END,
          'createdAt', to_char(review.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ) END,
        'endDate', CASE WHEN trip.page->>'durationDays' ~ '^[1-9][0-9]{0,3}$'
          THEN to_char(departure.departure_date + (trip.page->>'durationDays')::integer - 1, 'YYYY-MM-DD') END,
        'departureId',departure.id,
        'status', booking.status, 'customerRequest', ${customerRequestProjection},
        'holdExpiresAt', CASE WHEN booking.status = 'pending'
          THEN to_char(booking.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
        'name', booking.data->'name', 'email', booking.data->'email', 'phoneNumber', booking.data->'phoneNumber',
        'adultCount', booking.adult_count, 'childCount', booking.child_count, 'infantCount', booking.infant_count,
        'adultPriceVnd', booking.data->'adultPriceVnd', 'childPriceVnd', booking.data->'childPriceVnd',
        'infantPriceVnd', booking.data->'infantPriceVnd',
        'discountVnd', booking.data->'discountVnd', 'surchargeVnd', booking.data->'surchargeVnd',
        'totalVnd', booking.data->'totalVnd', 'paymentStatus', ${paymentStatus},
        'paidVnd', receipts.paid, 'remainingVnd', ${remainingVnd},
        'refundedVnd', refunds.refunded, 'refundStatus', ${refundStatus},
        'refunds', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'code', refund.code, 'amountVnd', refund.amount, 'method', refund.method,
            'occurredAt', to_char(refund.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          ) ORDER BY refund.occurred_at DESC, refund.refund_id DESC)
          FROM booking_refunds refund WHERE refund.booking_id = booking.id AND NOT refund.voided
            AND refund.code IS NOT NULL AND refund.method IS NOT NULL AND refund.occurred_at IS NOT NULL
        ), '[]'::jsonb),
        'passengers', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'name', passenger->'name', 'ageGroup', passenger->'ageGroup',
            'dateOfBirth', passenger->'dateOfBirth', 'gender', passenger->'gender', 'phoneNumber', passenger->'phoneNumber',
            'id', passenger->'id',
            'note', passenger->'customerNote'
          ) ORDER BY position)
          FROM jsonb_array_elements(NULLIF(booking.data->'passengers', 'null'::jsonb))
            WITH ORDINALITY AS passengers(passenger, position)
        ), '[]'::jsonb),
        'payments', receipts.payments,
        'history', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'action', history.action, 'createdAt', to_char(history.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          ) ORDER BY history.created_at, history.action <> 'created', history.id)
          FROM booking_history history WHERE history.booking_id = booking.id
            AND history.action IN ('created', 'confirmed', 'cancelled', 'expired', 'departure_changed',
              'customer_contact_updated', 'customer_passengers_updated')
        ), '[]'::jsonb)
      )) AS item, trip.page, departure.operation_status AS "departureOperationStatus"
      FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
      ${customerReviewJoins}
      CROSS JOIN LATERAL (
        SELECT COALESCE(NULLIF(localized.published_page, 'null'::jsonb), vi.published_page) AS page,
          ($4::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
          COALESCE(localized.published_page->>'durationDays', vi.published_page->>'durationDays') AS days
      ) trip
      CROSS JOIN LATERAL (
        SELECT coalesce(sum(collection.amount), 0) AS paid,
          coalesce(jsonb_agg(jsonb_build_object('paymentType', collection.payment_type, 'amountVnd', collection.amount)
            ORDER BY collection.created_at, collection.id), '[]'::jsonb) AS payments
        FROM booking_collections collection JOIN booking_receipts receipt ON receipt.collection_id = collection.id
        WHERE collection.booking_id = booking.id AND NOT receipt.voided
      ) receipts
      ${bookingRefundBalance}
      WHERE booking.id = $2 AND booking.data->>'customerUserId' = $3`,
      [locale, id, customerUserId, this.clock.now().toISOString()],
    );

    if (!row) {
      throw new NotFoundException('Booking not found');
    }

    const itinerary = bookingItinerary(row.page);
    const history = row.item.history.map(({ action, createdAt }) => ({
      action: action.replace(/^customer_/, ''),
      createdAt,
    }));

    const now = this.clock.now();
    const booking = {
      ...row.item,
      departureOperationStatus: row.departureOperationStatus,
    };

    return {
      ...row.item,
      history,
      itinerary,
      canEditDetails: canCustomerEditDetails(booking, now),
      canEditPassengers: canCustomerEditPassengers(booking, now),
      canRequestCancellation: canCustomerRequestCancellation(booking, now),
      canRequestDepartureChange: canCustomerRequestDepartureChange(
        booking,
        now,
      ),
    };
  }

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
        OR strpos(lower(${bookingCode}), lower($2)) > 0)`,
      ];

      if (filters.status === 'expiring') {
        values.push(this.clock.now().toISOString());
        conditions.push(
          `booking.status = 'pending' AND booking.hold_expires_at > $3::timestamptz AND booking.hold_expires_at < $3::timestamptz + interval '2 hours'`,
        );
      }

      if (filters.customerRequest === 'pending') {
        conditions.push(hasPendingCustomerRequest);
      }

      const fields = {
        inquiryId: "booking.data->>'inquiryId' =",
        status: 'booking.status =',
        paymentStatus: `${paymentStatus} =`,
        refundStatus: `${refundStatus} =`,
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
      const [requests] = await manager.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM booking_customer_requests WHERE status = 'pending'`,
      );

      return {
        items: rows.map(({ item }) => item),
        total: Number(total),
        filterDepartures,
        pendingCustomerRequestCount: Number(requests.total),
      };
    });
  }

  async checkReminder(request: BookingReminderCheck) {
    const { bookingId, customerUserId, occurrenceId, type } = request;
    const params = [this.clock.now(), bookingId, customerUserId, occurrenceId];

    if (type === 'DEPARTURE_REMINDER') {
      const [result] = await this.dataSource.query<{ eligible: boolean }[]>(
        `SELECT EXISTS(SELECT 1 ${eligibleMeetingReminders}
          AND booking.id=$2 AND booking.data->>'customerUserId'=$3
          AND booking.id::text || ':' || departure.id::text = $4
          AND departure.meeting_details->>'date'=$5
          AND departure.meeting_details->>'time'=$6
          AND departure.meeting_details->>'locationName'=$7) AS eligible`,
        [
          ...params,
          request.meetingDate,
          request.meetingTime,
          request.locationName,
        ],
      );

      return result;
    }

    const [result] = await this.dataSource.query<{ eligible: boolean }[]>(
      `SELECT EXISTS(SELECT 1 ${bookingInAppReminderSchedule}
        AND booking.id=$2 AND booking.data->>'customerUserId'=$3
        AND booking.id::text || ':' || departure.id::text || ':' ||
          to_char(reminder.due_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') = $4
        AND 'PAYMENT_' || upper(reminder.kind) || '_REMINDER'=$5
        AND reminder.deadline=$6::timestamptz) AS eligible`,
      [...params, type, request.deadline],
    );

    return result;
  }

  async reconciliationAssignee(transactionId: string) {
    const [task] = await this.dataSource.query<{ userId: string }[]>(
      "SELECT operator_id AS \"userId\" FROM departure_tasks WHERE kind='reconciliation' AND transaction_id=$1 AND status<>'completed' ORDER BY id LIMIT 1",
      [transactionId],
    );

    return task ?? {};
  }

  async get(id: string, locale: string, context: GrpcCallContext) {
    await this.expiry.expire(id, context);

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const booking = await getBooking(manager, id, locale);

      if (booking.customerRequest) {
        const rows = await manager.query<
          { item: NonNullable<Booking['customerRequest']> }[]
        >(bookingRequestHistory, [id]);
        booking.requestHistory = { items: rows.map(({ item }) => item) };
      }

      if (
        booking.status === 'cancelled' &&
        booking.cancellationReason === 'hold_expired'
      ) {
        return { ...booking, checkoutRunId: await checkoutRunId(manager, id) };
      }

      if (booking.status !== 'confirmed') {
        return booking;
      }

      const attendance = await readBookingAttendance(
        manager,
        booking.departureId,
        booking.id,
      );
      const status = new Map(
        attendance.map(({ rowKey, status }) => [rowKey, status]),
      );

      return {
        ...booking,
        passengers: booking.passengers.map((passenger) => ({
          ...passenger,
          attendanceStatus: status.get(passenger.id ?? '') ?? 'unmarked',
        })),
      };
    });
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
      `SELECT id, ${bookingCode} AS code
       FROM bookings booking WHERE departure_id = $1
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

  async customerDepartureChangeOptions(
    id: string,
    locale: string,
    customerUserId: string,
    context: GrpcCallContext,
  ) {
    await this.expiry.expire(id, context, customerUserId);

    const { item: current, departureOperationStatus } =
      await getBookingWithDepartureOperation(
        this.dataSource.manager,
        id,
        locale,
        customerUserId,
      );
    const now = this.clock.now();

    if (
      !canCustomerRequestDepartureChange(
        { ...current, departureOperationStatus },
        now,
      )
    ) {
      return { items: [] };
    }

    const rows = await this.dataSource.query<DepartureRow[]>(
      `${departureSelect()} WHERE departure.deleted_at IS NULL AND tour.deleted_at IS NULL
       AND departure.status = 'open' AND departure.operation_status <> 'departed' AND departure.tour_id = $3 AND departure.id <> $4
       AND departure.departure_date > ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
       AND departure.capacity - seats."heldSeats" - seats."confirmedSeats" >= $5
       ORDER BY departure.departure_date, departure.code_number`,
      [
        locale,
        now.toISOString(),
        current.tourId,
        current.departureId,
        current.adultCount + current.childCount + current.infantCount,
      ],
    );

    const items = rows.flatMap((row) => {
      try {
        const { totalVnd, priceDifferenceVnd } = departureChangePrice(
          current,
          row,
        );

        return [
          {
            departureId: row.id,
            departureDate: row.departureDate,
            totalVnd,
            priceDifferenceVnd:
              departureOperationStatus === 'cancelled'
                ? totalVnd - (current.retainedVnd ?? 0)
                : priceDifferenceVnd,
          },
        ];
      } catch (error) {
        if (error instanceof BadRequestException) {
          return [];
        }

        throw error;
      }
    });

    return { items };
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
