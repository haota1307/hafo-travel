import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager, In, IsNull } from 'typeorm';

import type {
  DepartureSortField,
  DepartureStatus,
} from '@common/constants/departure.constants';
import type { TourLocale } from '@common/constants/tour.constants';
import { DepartureEntity } from '@common/entities/departure.entity';
import { TourEntity } from '@common/entities/tour.entity';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  Departure,
  DepartureTourOption,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import { departureSeats } from '@booking/common/departure-capacity.expression';
import { isMeetingDateForDeparture } from '@booking/departure-operations/domain/departure-meeting';
import {
  departureCode,
  departureDateText,
  departureTourRows,
  tourLabels,
  tourTitle,
  vietnamToday,
} from '@booking/departure/repositories/departure.expression';
import {
  runIdempotentCreate,
  type CreateScope,
} from '@booking/idempotency/create-idempotency';

const departureRows = `
  ${departureTourRows}
  CROSS JOIN LATERAL (${departureSeats}) AS seats`;

const departureFields = `
  departure.id,
  ${departureCode} AS code,
  departure.tour_id AS "tourId",
  ${tourTitle} AS "tourTitle",
  ${departureDateText} AS "departureDate",
  departure.capacity,
  seats."heldSeats" AS "heldSeats",
  seats."confirmedSeats" AS "confirmedSeats",
  departure.capacity - seats."heldSeats" - seats."confirmedSeats" AS "remainingSeats",
  departure.price_vnd AS "priceVnd",
  departure.child_price_vnd AS "childPriceVnd",
  departure.infant_price_vnd AS "infantPriceVnd",
  departure.status,
  departure.operation_status AS "operationStatus",
  departure.meeting_details->>'date' AS "meetingDate",
  (tour.deleted_at IS NOT NULL) AS "tourDeleted"`;

const departureSortColumns = {
  tourTitle: `lower(${tourTitle})`,
  departureDate: 'departure.departure_date',
  capacity: 'departure.capacity',
  priceVnd: 'departure.price_vnd',
  status: 'departure.status',
} satisfies Record<DepartureSortField, string>;

export type DepartureRow = Omit<
  Departure,
  'priceVnd' | 'childPriceVnd' | 'infantPriceVnd'
> & {
  priceVnd: string;
  childPriceVnd: string | null;
  infantPriceVnd: string | null;
  meetingDate: string | null;
};

export type DepartureValues = Pick<
  Departure,
  'tourId' | 'departureDate' | 'capacity' | 'priceVnd'
> & {
  status: DepartureStatus;
  childPriceVnd?: number | null;
  infantPriceVnd?: number | null;
};

type DepartureListOptions = {
  locale: TourLocale;
  page: number;
  limit: number;
  search: string;
  upcoming: boolean;
  status?: DepartureStatus;
  sortBy?: DepartureSortField;
  descending: boolean;
};

function departureChanges(current: DepartureRow, saved: DepartureRow) {
  const fields: AuditField[] = [];

  for (const name of ['tourId', 'capacity', 'status'] as const) {
    if (current[name] !== saved[name]) {
      fields.push({
        name,
        before: String(current[name]),
        after: String(saved[name]),
      });
    }
  }

  for (const name of [
    'departureDate',
    'priceVnd',
    'childPriceVnd',
    'infantPriceVnd',
  ] as const) {
    if (current[name] !== saved[name]) {
      fields.push({ name });
    }
  }

  return fields;
}

@Injectable()
export class DepartureRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async list({
    locale,
    page,
    limit,
    search,
    status,
    upcoming,
    sortBy = 'departureDate',
    descending,
  }: DepartureListOptions) {
    const orderBy = `${departureSortColumns[sortBy]} ${descending ? 'DESC' : 'ASC'}, departure.code_number`;

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const filter = `
        WHERE departure.deleted_at IS NULL
        AND ($3 = '' OR strpos(lower(${departureCode}), lower($3)) > 0
          OR strpos(lower(${tourTitle}), lower($3)) > 0
          OR strpos(${departureDateText}, $3) > 0
          OR strpos(to_char(departure.departure_date, 'DD/MM/YYYY'), $3) > 0)
        AND ($4 = '' OR departure.status = $4)
        AND (NOT $5::boolean OR (tour.deleted_at IS NULL AND departure.departure_date >= ${vietnamToday}))`;
      const parameters = [
        locale,
        this.clock.now().toISOString(),
        search,
        status ?? '',
        upcoming,
      ];

      const items = await manager.query<DepartureRow[]>(
        `SELECT ${departureFields} ${departureRows} ${filter}
         ORDER BY ${orderBy}
         LIMIT $6 OFFSET $7`,
        [...parameters, limit, (page - 1) * limit],
      );
      const [{ total }] = await manager.query<{ total: string }[]>(
        `SELECT count(*) AS total ${departureRows} ${filter}`,
        parameters,
      );

      return { items, total: Number(total) };
    });
  }

  async get(
    id: string,
    locale: TourLocale,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const [departure] = await manager.query<DepartureRow[]>(
      `SELECT ${departureFields} ${departureRows}
       WHERE departure.id = $3 AND departure.deleted_at IS NULL`,
      [locale, this.clock.now().toISOString(), id],
    );

    return departure;
  }

  listTours(locale: TourLocale) {
    return this.dataSource.query<DepartureTourOption[]>(
      `SELECT tour.id, ${tourTitle} AS title FROM tours AS tour ${tourLabels}
       WHERE tour.deleted_at IS NULL
       ORDER BY title, tour.sort_order`,
      [locale],
    );
  }

  async softDeleteMany(ids: string[], deletedBy: string, processId?: string) {
    return this.dataSource.transaction(async (manager) => {
      const locked = await this.lockDepartures(manager, ids);

      const [active] = await manager.query<{ id: string }[]>(
        `SELECT departure_id AS id FROM bookings WHERE departure_id = ANY($1::uuid[])
         AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > $2::timestamptz)) LIMIT 1`,
        [ids, this.clock.now().toISOString()],
      );

      if (active) {
        throw new ConflictException('DEPARTURE_HAS_ACTIVE_BOOKINGS');
      }

      const result = await manager.update(
        DepartureEntity,
        { id: In(ids), deletedAt: IsNull() },
        {
          deletedAt: () => 'CURRENT_TIMESTAMP',
          deletedBy,
          meetingPointId: null,
          meetingPointSource: null,
        },
      );

      const context = staffBookingAudit(deletedBy, this.clock.now(), processId);

      for (const { id, code } of locked) {
        await recordBookingAudit(manager, context, 'departure.delete', {
          id,
          code,
        });
      }

      return result.affected ?? 0;
    });
  }

  async updateStatusMany(
    ids: string[],
    status: DepartureStatus,
    actorUserId: string,
    processId?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const locked = await this.lockDepartures(manager, ids);

      if (
        status === 'open' &&
        locked.some(
          (row) => !['preparing', 'gathering'].includes(row.operationStatus),
        )
      ) {
        throw new ConflictException('DEPARTURE_ALREADY_DEPARTED');
      }

      const result = await manager
        .createQueryBuilder()
        .update(DepartureEntity)
        .set({ status })
        .where('id IN (:...ids)', { ids })
        .andWhere('deleted_at IS NULL')
        .andWhere('status <> :status', { status })
        .andWhere(
          `EXISTS (
        SELECT 1 FROM tours AS tour
        WHERE tour.id = departures.tour_id AND tour.deleted_at IS NULL
        FOR SHARE
      )`,
        )
        .returning('id')
        .execute();

      const changed = new Set(
        (result.raw as { id: string }[]).map((row) => row.id),
      );
      const context = staffBookingAudit(
        actorUserId,
        this.clock.now(),
        processId,
      );

      for (const { id, code, status: before } of locked) {
        if (changed.has(id)) {
          await recordBookingAudit(
            manager,
            context,
            'departure.status',
            { id, code },
            [{ name: 'status', before, after: status }],
          );
        }
      }

      return result.affected ?? 0;
    });
  }

  write(
    id: string | undefined,
    locale: TourLocale,
    values: DepartureValues,
    actorUserId: string,
    processId?: string,
    createScope?: CreateScope,
  ) {
    const write = async (manager: EntityManager) => {
      let current: DepartureRow | undefined;

      if (id) {
        await this.lockDepartures(manager, [id]);

        current = await this.get(id, locale, manager);

        if (!current) {
          throw new NotFoundException('Departure not found');
        }

        if (
          current.operationStatus !== 'preparing' &&
          current.operationStatus !== 'gathering' &&
          values.status === 'open'
        ) {
          throw new ConflictException('DEPARTURE_ALREADY_DEPARTED');
        }

        const occupiedSeats = current.heldSeats + current.confirmedSeats;

        if (values.capacity < occupiedSeats) {
          throw new ConflictException('DEPARTURE_CAPACITY_EXCEEDED');
        }
        if (
          occupiedSeats > 0 &&
          (current.tourId !== values.tourId ||
            current.departureDate !== values.departureDate)
        ) {
          throw new ConflictException('DEPARTURE_HAS_ACTIVE_BOOKINGS');
        }
        if (
          current.meetingDate &&
          !isMeetingDateForDeparture(current.meetingDate, values.departureDate)
        ) {
          throw new ConflictException('INVALID_DEPARTURE_MEETING_DATE');
        }
      }

      const tour = await manager.findOne(TourEntity, {
        select: { id: true },
        where: { id: values.tourId },
        lock: { mode: 'pessimistic_read' },
      });

      if (!tour) {
        throw new NotFoundException('Tour not found');
      }

      const { childPriceVnd, infantPriceVnd, ...details } = values;
      const data = {
        ...details,
        priceVnd: String(details.priceVnd),
        childPriceVnd:
          typeof childPriceVnd === 'number'
            ? String(childPriceVnd)
            : childPriceVnd,
        infantPriceVnd:
          typeof infantPriceVnd === 'number'
            ? String(infantPriceVnd)
            : infantPriceVnd,
      };

      if (id && current) {
        const result = await manager.update(
          DepartureEntity,
          { id, deletedAt: IsNull() },
          data,
        );

        if (!result.affected) {
          throw new NotFoundException('Departure not found');
        }

        const saved = await this.get(current.id, locale, manager);
        const fields = departureChanges(current, saved);

        if (fields.length) {
          await recordBookingAudit(
            manager,
            staffBookingAudit(actorUserId, this.clock.now(), processId),
            fields.length === 1 && fields[0].name === 'status'
              ? 'departure.status'
              : 'departure.update',
            { id: saved.id, code: saved.code },
            fields,
          );
        }

        return saved;
      }

      const newId = randomUUID();

      await manager.insert(DepartureEntity, { id: newId, ...data });

      const saved = await this.get(newId, locale, manager);

      await recordBookingAudit(
        manager,
        staffBookingAudit(actorUserId, this.clock.now(), processId),
        'departure.create',
        { id: newId, code: saved.code },
        [{ name: 'status', after: saved.status }],
      );

      return saved;
    };

    if (createScope) {
      return runIdempotentCreate(
        this.dataSource.manager,
        createScope,
        { locale, ...values },
        write,
      );
    }

    return this.dataSource.transaction(write);
  }

  private lockDepartures(manager: EntityManager, ids: string[]) {
    return manager.query<
      {
        id: string;
        code: string;
        status: DepartureStatus;
        operationStatus: string;
      }[]
    >(
      `SELECT id, ${departureCode} AS code, status, operation_status AS "operationStatus" FROM departures AS departure
       WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY id FOR UPDATE`,
      [ids],
    );
  }
}
