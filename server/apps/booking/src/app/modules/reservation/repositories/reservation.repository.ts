import { getProcessId } from '@common/utils/string.util';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import { bookingEditActions } from '@common/constants/audit/booking-edit';
import type { BookingSortField } from '@common/constants/booking.constants';
import type {
  Booking,
  BookingDuplicateRequest,
  UpdateBookingContactRequest,
  AdjustBookingPriceRequest,
  BookingDeparture,
  BookingHistory,
  BookingListQuery,
  BookingFilterDeparture,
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
import { createBookingData } from '@booking/reservation/domain/booking-creation';
import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingHoldCutoff,
  bookingTotal,
  isBookingEditable,
  isBookingExpired,
} from '@booking/reservation/domain/booking-policy';

import { runIdempotentCreate } from '@booking/idempotency/create-idempotency';
import { cancelBooking } from '@booking/reservation/repositories/booking-cancellation';

import { updateBookingCounts } from '@booking/reservation/repositories/booking-counts';
import { changeBookingDeparture } from '@booking/reservation/repositories/booking-change-departure';

const title = `COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug)`;
const joins = `JOIN tours tour ON tour.id = departure.tour_id
  LEFT JOIN tour_locales localized ON localized.tour_id = tour.id AND localized.locale = $1
  LEFT JOIN tour_locales vi ON vi.tour_id = tour.id AND vi.locale = 'vi'`;
const occupied = `SELECT
  COALESCE(sum(adult_count::bigint + child_count + infant_count) FILTER (WHERE status = 'pending' AND hold_expires_at > $2::timestamptz), 0)::integer AS "heldSeats",
  COALESCE(sum(adult_count::bigint + child_count + infant_count) FILTER (WHERE status = 'confirmed'), 0)::integer AS "confirmedSeats"
  FROM bookings WHERE departure_id = departure.id`;
const bookingSelect = `SELECT booking.data || jsonb_build_object(
  'id', booking.id, 'code', 'DT-' || lpad(booking.code_number::text, greatest(3, length(booking.code_number::text)), '0'),
  'departureId', booking.departure_id, 'departureCode', 'KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0'),
  'tourId', departure.tour_id, 'tourTitle', ${title}, 'departureDate', to_char(departure.departure_date, 'YYYY-MM-DD'),
  'adultCount', booking.adult_count, 'childCount', booking.child_count, 'infantCount', booking.infant_count,
  'status', booking.status, 'holdExpiresAt', to_char(booking.hold_expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'createdAt', to_char(booking.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'createdBy', booking.created_by
  ) AS item FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}`;

const bookingSortColumns = {
  code: 'booking.code_number',
  name: "lower(booking.data->>'name')",
  tourTitle: `lower(${title})`,
  departureDate: 'departure.departure_date',
  guests:
    '(booking.adult_count::bigint + booking.child_count + booking.infant_count)',
  totalVnd: "(booking.data->>'totalVnd')::bigint",
  status: 'booking.status',
  createdAt: 'booking.created_at',
  holdExpiresAt: 'booking.hold_expires_at',
  createdBy: 'booking.created_by',
} satisfies Record<BookingSortField, string>;

type BookingListOptions = Omit<BookingListQuery, 'sortBy' | 'sortOrder'> & {
  sortBy?: BookingSortField;
  descending: boolean;
};

type DepartureRow = Omit<
  BookingDeparture,
  'priceVnd' | 'childPriceVnd' | 'infantPriceVnd'
> & {
  status: string;
  tourDeleted: boolean;
  priceVnd: string;
  childPriceVnd: string | null;
  infantPriceVnd: string | null;
};

@Injectable()
export class BookingClock {
  now() {
    return new Date();
  }
}

@Injectable()
export class ReservationRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async list({
    locale,
    page = 1,
    limit = 10,
    search = '',
    sortBy,
    descending,
    ...filters
  }: BookingListOptions) {
    await this.expire();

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

  async get(id: string, locale: string, manager?: EntityManager) {
    if (!manager) {
      await this.expire();
    }

    const [row] = await (manager ?? this.dataSource.manager).query<
      { item: Booking }[]
    >(`${bookingSelect} WHERE booking.id = $2`, [locale, id]);

    if (!row) {
      throw new NotFoundException('Booking not found');
    }

    return row.item;
  }

  async history(id: string, locale: string) {
    await this.get(id, locale);

    const items = await this.dataSource.query<BookingHistory[]>(
      `SELECT id, action, actor_user_id AS "actorUserId",
       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
       before_data::text AS "beforeJson", after_data::text AS "afterJson"
       FROM booking_history WHERE booking_id = $1 ORDER BY created_at, id`,
      [id],
    );

    return {
      items: items.map(({ beforeJson, ...item }) => ({
        ...item,
        ...(beforeJson ? { beforeJson } : {}),
      })),
    };
  }

  async departures(locale: string, canConfirm = false) {
    await this.expire();

    const now = this.clock.now().toISOString();
    const rows = await this.dataSource.query<DepartureRow[]>(
      `${this.departureSelect()} WHERE departure.deleted_at IS NULL AND tour.deleted_at IS NULL
       AND departure.status = 'open' AND departure.departure_date >= ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + CASE WHEN $3::boolean THEN 0 ELSE 1 END
       ORDER BY departure.departure_date, departure.code_number`,
      [locale, now, canConfirm],
    );

    return { items: rows.map((row) => this.mapDeparture(row)) };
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

        const updated = await this.get(request.id, request.locale, manager);

        await this.recordHistory(
          manager,
          'contact_updated',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await this.recordEdit(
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

  async countOptions(id: string, locale: string) {
    const booking = await this.get(id, locale);
    const [row] = await this.dataSource.query<DepartureRow[]>(
      `${this.departureSelect()} WHERE departure.id = $3`,
      [locale, this.clock.now().toISOString(), booking.departureId],
    );

    return this.mapDeparture(row);
  }

  async changeDepartureOptions(id: string, locale: string) {
    const current = await this.get(id, locale);
    const options = await this.departures(
      locale,
      current.status === 'confirmed',
    );

    return {
      items: options.items.filter((item) => item.id !== current.departureId),
    };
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

        const updated = await this.get(request.id, request.locale, manager);

        await this.recordHistory(
          manager,
          'price_adjusted',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await this.recordEdit(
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

        const saved = await this.get(request.id, request.locale, manager);

        await this.recordHistory(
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

        const updated = await this.get(request.id, request.locale, manager);

        await this.recordHistory(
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

  async recordEdit(
    manager: EntityManager,
    action: keyof typeof bookingEditActions,
    actorUserId: string,
    now: Date,
    before: Booking,
    after: Booking,
    processId?: string,
  ) {
    const rules: Record<string, string> = bookingEditActions[action].fields;
    const fields = (Object.keys(rules) as (keyof Booking)[])
      .filter(
        (name) => !isDeepStrictEqual(before[name] ?? null, after[name] ?? null),
      )
      .map((name) => {
        if (rules[name] === 'changed') {
          return { name };
        }

        return {
          name,
          before: String(before[name]),
          after: String(after[name]),
        };
      });

    if (fields.length) {
      await recordBookingAudit(
        manager,
        staffBookingAudit(actorUserId, now, processId),
        action,
        { id: after.id, code: after.code },
        fields,
      );
    }
  }

  async recordHistory(
    manager: EntityManager,
    action: string,
    actorUserId: string,
    now: Date,
    before: Booking,
    after: Booking & { reason?: string },
  ) {
    await manager.query(
      `INSERT INTO booking_history (id, booking_id, action, actor_user_id, created_at, before_data, after_data) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
      [
        randomUUID(),
        before.id,
        action,
        actorUserId,
        now.toISOString(),
        JSON.stringify(before),
        JSON.stringify(after),
      ],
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
      const before = await this.get(request.id, request.locale, manager);

      await manager.query(
        'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [[before.departureId, ...departureIds]],
      );
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        request.id,
      ]);

      const current = await this.get(request.id, request.locale, manager);
      const now = this.clock.now();

      if (current.departureId !== before.departureId) {
        throw new ConflictException(unavailable);
      }
      if (isBookingExpired(current, now)) {
        await this.expireBooking(manager, current, now);

        return undefined;
      }

      return write(manager, current, now);
    });

    if (!saved) {
      throw new ConflictException(unavailable);
    }

    return saved;
  }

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
          const current = await this.get(booking.id, 'vi', manager);

          await this.expireBooking(manager, current, now);
        }
      });
    }
  }

  private async expireBooking(
    manager: EntityManager,
    current: Booking,
    now: Date,
  ) {
    await manager.query(
      `UPDATE bookings SET status = 'cancelled', data = data || '{"cancellationReason":"hold_expired"}'::jsonb WHERE id = $1`,
      [current.id],
    );

    const saved = {
      ...current,
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    };

    await manager.query(
      `INSERT INTO booking_history (id, booking_id, action, actor_user_id, created_at, before_data, after_data) VALUES ($1, $2, 'expired', 'system', $3, $4::jsonb, $5::jsonb)`,
      [
        randomUUID(),
        current.id,
        now.toISOString(),
        JSON.stringify(current),
        JSON.stringify(saved),
      ],
    );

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

        const saved = await this.get(request.id, request.locale, manager);

        await this.recordHistory(
          manager,
          'passengers_updated',
          request.actorUserId,
          now,
          current,
          saved,
        );

        await this.recordEdit(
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

  private departureSelect() {
    return `SELECT departure.id,
      'KH-' || lpad(departure.code_number::text, greatest(3, length(departure.code_number::text)), '0') AS code,
      tour.slug AS "tourSlug", departure.tour_id AS "tourId", ${title} AS "tourTitle", to_char(departure.departure_date, 'YYYY-MM-DD') AS "departureDate",
      departure.capacity, departure.price_vnd AS "priceVnd", departure.child_price_vnd AS "childPriceVnd", departure.infant_price_vnd AS "infantPriceVnd",
      jsonb_build_object('childMinAge', COALESCE(tour.child_min_age, 2), 'adultMinAge', COALESCE(tour.adult_min_age, 12)) AS "guestAgeRules",
      seats."heldSeats", seats."confirmedSeats", departure.capacity - seats."heldSeats" - seats."confirmedSeats" AS "remainingSeats",
      departure.status, tour.deleted_at IS NOT NULL AS "tourDeleted"
      FROM departures departure ${joins} CROSS JOIN LATERAL (${occupied}) seats`;
  }

  private mapDeparture(row: DepartureRow): BookingDeparture {
    return {
      id: row.id,
      code: row.code,
      tourId: row.tourId,
      tourSlug: row.tourSlug,
      tourTitle: row.tourTitle,
      departureDate: row.departureDate,
      capacity: row.capacity,
      priceVnd: Number(row.priceVnd),
      childPriceVnd:
        row.childPriceVnd == null ? undefined : Number(row.childPriceVnd),
      infantPriceVnd:
        row.infantPriceVnd == null ? undefined : Number(row.infantPriceVnd),
      heldSeats: row.heldSeats,
      confirmedSeats: row.confirmedSeats,
      remainingSeats: row.remainingSeats,
      guestAgeRules: row.guestAgeRules,
    };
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
      `${this.departureSelect()} WHERE departure.id = $3 AND departure.deleted_at IS NULL FOR SHARE OF tour`,
      [request.locale, now.toISOString(), request.departureId],
    );
    const { data, holdExpiresAt, status } = createBookingData(
      row
        ? {
            ...this.mapDeparture(row),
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
    const saved = await this.get(id, request.locale, manager);

    await manager.query(
      `INSERT INTO booking_history (id, booking_id, action, actor_user_id, created_at, after_data) VALUES ($1, $2, 'created', $3, $4, $5::jsonb)`,
      [
        randomUUID(),
        id,
        request.actorUserId,
        now.toISOString(),
        JSON.stringify(saved),
      ],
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
