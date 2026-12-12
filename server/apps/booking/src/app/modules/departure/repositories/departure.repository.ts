import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager, In, IsNull } from 'typeorm';

import type {
  DepartureSortField,
  DepartureStatus,
} from '@common/constants/departure.constants';
import type {
  Departure,
  DepartureTourOption,
} from '@common/interfaces/grpc/booking/v1/booking';

import type { TourLocale } from '@booking/catalog/catalog.constants';
import { TourEntity } from '@booking/catalog/entities/tour.entity';
import { DepartureEntity } from '@booking/departure/entities/departure.entity';
import {
  departureCode,
  departureDateText,
  vietnamToday,
} from '@booking/departure/repositories/departure.expression';
import {
  runIdempotentCreate,
  type CreateScope,
} from '@booking/idempotency/create-idempotency';

const tourLabels = `
  LEFT JOIN tour_locales AS localized ON localized.tour_id = tour.id AND localized.locale = $1
  LEFT JOIN tour_locales AS vi ON vi.tour_id = tour.id AND vi.locale = 'vi'`;

const tourTitle = `COALESCE(NULLIF(localized.draft_page->>'title', ''), NULLIF(vi.draft_page->>'title', ''), tour.slug)`;
const departureRows = `
  FROM departures AS departure JOIN tours AS tour ON tour.id = departure.tour_id
  ${tourLabels}`;

const departureFields = `
  departure.id,
  ${departureCode} AS code,
  departure.tour_id AS "tourId",
  ${tourTitle} AS "tourTitle",
  ${departureDateText} AS "departureDate",
  departure.capacity,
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
  constructor(private readonly dataSource: DataSource) {}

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
        AND ($2 = '' OR strpos(lower(${departureCode}), lower($2)) > 0
          OR strpos(lower(${tourTitle}), lower($2)) > 0
          OR strpos(${departureDateText}, $2) > 0
          OR strpos(to_char(departure.departure_date, 'DD/MM/YYYY'), $2) > 0)
        AND ($3 = '' OR departure.status = $3)
        AND (NOT $4::boolean OR (tour.deleted_at IS NULL AND departure.departure_date >= ${vietnamToday}))`;
      const parameters = [locale, search, status ?? '', upcoming];

      const items = await manager.query<DepartureRow[]>(
        `SELECT ${departureFields} ${departureRows} ${filter}
         ORDER BY ${orderBy}
         LIMIT $5 OFFSET $6`,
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
       WHERE departure.id = $2 AND departure.deleted_at IS NULL`,
      [locale, id],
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
    const result = await this.dataSource.manager.update(
      DepartureEntity,
      { id: In(ids), deletedAt: IsNull() },
      { deletedAt: () => 'CURRENT_TIMESTAMP', deletedBy },
    );

    return result.affected ?? 0;
  }

  async updateStatusMany(ids: string[], status: DepartureStatus) {
    const result = await this.dataSource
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
  }

  write(
    id: string | undefined,
    locale: TourLocale,
    values: DepartureValues,
    createScope?: CreateScope,
  ) {
    const write = async (manager: EntityManager) => {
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
}
