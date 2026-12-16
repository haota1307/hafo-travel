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
import type {
  Departure,
  DepartureTourOption,
} from '@common/interfaces/grpc/booking/v1/booking';
import { DepartureEntity } from '@common/schemas/departure.entity';
import { TourEntity } from '@common/schemas/tour.entity';

import {
  departureCode,
  departureDateText,
  vietnamToday,
} from '@booking/departure/repositories/departure.expression';
import {
  runIdempotentCreate,
  type CreateScope,
} from '@booking/idempotency/create-idempotency';
import { BookingClock } from '@booking/reservation/repositories/reservation.repository';

const tourLabels = `
  LEFT JOIN tour_locales AS localized ON localized.tour_id = tour.id AND localized.locale = $1
  LEFT JOIN tour_locales AS vi ON vi.tour_id = tour.id AND vi.locale = 'vi'`;

const tourTitle = `COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug)`;
const departureRows = `
  FROM departures AS departure JOIN tours AS tour ON tour.id = departure.tour_id
  ${tourLabels}
  CROSS JOIN LATERAL (
    SELECT COALESCE(sum(adult_count::bigint + child_count + infant_count) FILTER (
      WHERE status = 'pending' AND hold_expires_at > $2::timestamptz
    ), 0)::integer AS held,
    COALESCE(sum(adult_count::bigint + child_count + infant_count) FILTER (
      WHERE status = 'confirmed'
    ), 0)::integer AS confirmed
    FROM bookings WHERE departure_id = departure.id
  ) AS seats`;

const departureFields = `
  departure.id,
  ${departureCode} AS code,
  departure.tour_id AS "tourId",
  ${tourTitle} AS "tourTitle",
  ${departureDateText} AS "departureDate",
  departure.capacity,
  seats.held AS "heldSeats",
  seats.confirmed AS "confirmedSeats",
  departure.capacity - seats.held - seats.confirmed AS "remainingSeats",
  departure.price_vnd AS "priceVnd",
  departure.child_price_vnd AS "childPriceVnd",
  departure.infant_price_vnd AS "infantPriceVnd",
  departure.status,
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

  async softDeleteMany(ids: string[], deletedBy: string) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockDepartures(manager, ids);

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
        { deletedAt: () => 'CURRENT_TIMESTAMP', deletedBy },
      );

      return result.affected ?? 0;
    });
  }

  async updateStatusMany(ids: string[], status: DepartureStatus) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockDepartures(manager, ids);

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
        .execute();

      return result.affected ?? 0;
    });
  }

  write(
    id: string | undefined,
    locale: TourLocale,
    values: DepartureValues,
    createScope?: CreateScope,
  ) {
    const write = async (manager: EntityManager) => {
      if (id) {
        await this.lockDepartures(manager, [id]);

        const current = await this.get(id, locale, manager);

        if (!current) {
          throw new NotFoundException('Departure not found');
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

      if (id) {
        const result = await manager.update(
          DepartureEntity,
          { id, deletedAt: IsNull() },
          data,
        );

        if (!result.affected) {
          throw new NotFoundException('Departure not found');
        }

        return this.get(id, locale, manager);
      }

      const newId = randomUUID();

      await manager.insert(DepartureEntity, { id: newId, ...data });

      return this.get(newId, locale, manager);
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
    return manager.query(
      'SELECT id FROM departures WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY id FOR UPDATE',
      [ids],
    );
  }
}
