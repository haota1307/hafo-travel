import { isDeepStrictEqual } from 'node:util';
import { bookingItinerary } from '@booking/catalog/mappers/public-tour.mapper';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull, type EntityManager } from 'typeorm';

import {
  type TourLocale,
  TOUR_STATUSES,
  type TourSortField,
  type TourStatus,
  TOUR_PAGE_LIMITS,
} from '@common/constants/tour.constants';
import type {
  TourGuestAgeRules,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import { reservedTourSlugs } from '@booking/catalog/catalog.constants';
import {
  staffBookingAudit,
  recordBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import { maxUnsignedInteger } from '@booking/common/booking.constants';
import { departureSeatsAt } from '@booking/common/departure-capacity.expression';
import {
  departureCode,
  departureDateText,
  eligiblePublicDeparture,
} from '@booking/departure/repositories/departure.expression';
import {
  runIdempotentCreate,
  type CreateScope,
} from '@booking/idempotency/create-idempotency';

const tourSummaries = `
  FROM tours AS tour
  LEFT JOIN tour_locales AS vi ON vi.tour_id = tour.id AND vi.locale = 'vi'
  LEFT JOIN tour_locales AS en ON en.tour_id = tour.id AND en.locale = 'en'`;

const requestedPage = `CASE WHEN $1 = 'en' THEN en.draft_page ELSE vi.draft_page END`;
const summaryTitle = `COALESCE(NULLIF((${requestedPage})->>'title', ''), vi.draft_page->>'title', tour.slug)`;
const summaryLocation = `COALESCE(NULLIF((${requestedPage})->>'locationLabel', ''), vi.draft_page->>'locationLabel', '')`;
const summaryFields = `
  tour.id,
  tour.slug,
  ${summaryTitle} AS title,
  ${summaryLocation} AS "locationLabel",
  COALESCE((${requestedPage})->>'durationDays', vi.draft_page->>'durationDays')::integer AS "durationDays",
  vi.version AS "viVersion",
  vi.published_at AS "viPublishedAt",
  vi.draft_page IS DISTINCT FROM vi.published_page AS "viHasChanges",
  en.version AS "enVersion",
  en.published_at AS "enPublishedAt",
  en.draft_page IS DISTINCT FROM en.published_page AS "enHasChanges"`;

const isPublished =
  '(vi.published_at IS NOT NULL OR en.published_at IS NOT NULL)';
const matchesStatus = `($3 = '' OR ($3 = 'published' AND ${isPublished}) OR ($3 = 'draft' AND NOT ${isPublished}))`;
const guestAgeFields = `tour.child_min_age AS "childMinAge", tour.adult_min_age AS "adultMinAge"`;
const upcomingDepartures = (includeCapacity = false) => `COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
    'id', departure.id,
    'code', ${departureCode},
    'departureDate', ${departureDateText},
    'priceVnd', departure.price_vnd::text,
    'childPriceVnd', departure.child_price_vnd::text,
    'infantPriceVnd', departure.infant_price_vnd::text
    ${includeCapacity ? `, 'remainingSeats', greatest(0, departure.capacity - seats."heldSeats" - seats."confirmedSeats")` : ''}
  ) ORDER BY departure.departure_date, departure.code_number)
  FROM departures AS departure
  ${includeCapacity ? `CROSS JOIN LATERAL (${departureSeatsAt('$3::timestamptz')}) AS seats` : ''}
  WHERE departure.tour_id = tour.id AND ${eligiblePublicDeparture}
), '[]'::jsonb) AS departures`;

function publicationOrder(locale: TourLocale) {
  return `CASE
    WHEN ${locale}.version IS NULL THEN 0
    WHEN ${locale}.published_at IS NULL THEN 1
    WHEN ${locale}.draft_page IS NOT DISTINCT FROM ${locale}.published_page THEN 2
    ELSE 3
  END`;
}

const tourSortColumns = {
  title: `lower(${summaryTitle})`,
  locationLabel: `lower(${summaryLocation})`,
  durationDays: '"durationDays"',
  vi: publicationOrder('vi'),
  en: publicationOrder('en'),
} satisfies Record<TourSortField, string>;

type TourListOptions = {
  locale: TourLocale;
  page: number;
  limit: number;
  search: string;
  status?: TourStatus;
  sortBy?: TourSortField;
  descending: boolean;
};

export type TourSummaryRow = {
  id: string;
  slug: string;
  title: string;
  locationLabel: string;
  durationDays: number | null;
  viVersion: string | null;
  viPublishedAt: Date | null;
  viHasChanges: boolean;
  enVersion: string | null;
  enPublishedAt: Date | null;
  enHasChanges: boolean;
};

export type TourDepartureRow = {
  id: string;
  code: string;
  departureDate: string;
  priceVnd: string;
  childPriceVnd: string | null;
  infantPriceVnd: string | null;
  remainingSeats?: number;
};

type GuestAgeRow = Pick<TourEntity, 'childMinAge' | 'adultMinAge'>;

export type TourDetailRow = TourSummaryRow &
  GuestAgeRow & {
    publicId: number;
    publishedTitle: string | null;
    draftPage: TourPage | null;
    departures: TourDepartureRow[];
  };

export type PublicTourCardRow = {
  slug: string;
  publicId: number;
  page: Pick<
    TourPage,
    | 'title'
    | 'locationLabel'
    | 'cardTitle'
    | 'cardProperties'
    | 'images'
    | 'coverImage'
  >;
  fromPriceVnd: string | null;
};

export type PublicTourRow = GuestAgeRow & {
  slug: string;
  publicId: number;
  page: TourPage;
  publishedTitles: Partial<Record<TourLocale, string | null>>;
  departures: TourDepartureRow[];
};

@Injectable()
export class CatalogRepository {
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
    sortBy,
    descending,
  }: TourListOptions) {
    const fallbackOrder = 'tour.sort_order DESC';
    const orderBy = sortBy
      ? `${tourSortColumns[sortBy]} ${descending ? 'DESC' : 'ASC'} NULLS LAST, ${fallbackOrder}`
      : fallbackOrder;

    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const filter = `
        WHERE tour.deleted_at IS NULL
        AND ($2 = '' OR strpos(lower(tour.slug), lower($2)) > 0
          OR strpos(lower(${summaryTitle}), lower($2)) > 0
          OR strpos(lower(${summaryLocation}), lower($2)) > 0)`;
      const parameters = [locale, search];

      const items = await manager.query<TourSummaryRow[]>(
        `SELECT ${summaryFields} ${tourSummaries} ${filter} AND ${matchesStatus}
         ORDER BY ${orderBy}
         LIMIT $4 OFFSET $5`,
        [...parameters, status ?? '', limit, (page - 1) * limit],
      );
      const [{ published, draft }] = await manager.query<
        Record<TourStatus, string>[]
      >(
        `SELECT count(*) FILTER (WHERE ${isPublished}) AS published,
                count(*) FILTER (WHERE NOT ${isPublished}) AS draft
         ${tourSummaries} ${filter}`,
        parameters,
      );
      const counts = { published: Number(published), draft: Number(draft) };

      return {
        items,
        total: status ? counts[status] : counts.draft + counts.published,
        statusCounts: TOUR_STATUSES.map((status) => ({
          status,
          count: counts[status],
        })),
      };
    });
  }

  async get(
    id: string,
    locale: TourLocale,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const [tour] = await manager.query<TourDetailRow[]>(
      `SELECT ${summaryFields}, (${requestedPage}) AS "draftPage", ${guestAgeFields}, ${upcomingDepartures()},
        tour.public_id AS "publicId",
        (CASE WHEN $1 = 'en' THEN en.published_page ELSE vi.published_page END)->>'title' AS "publishedTitle"
       ${tourSummaries} WHERE tour.id = $2 AND tour.deleted_at IS NULL`,
      [locale, id],
    );

    return tour;
  }

  async updateGuestAgeRules(
    id: string,
    rules: TourGuestAgeRules | null,
    audit: BookingAuditContext,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const tour = await manager.findOne(TourEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!tour) {
        throw new NotFoundException('Tour not found');
      }

      const changes = {
        childMinAge: rules?.childMinAge ?? null,
        adultMinAge: rules?.adultMinAge ?? null,
      };
      const fields = (['childMinAge', 'adultMinAge'] as const)
        .filter((name) => tour[name] !== changes[name])
        .map((name) => ({
          name,
          before: tour[name]?.toString(),
          after: changes[name]?.toString(),
        }));

      if (!fields.length) {
        return;
      }

      await manager.update(TourEntity, { id }, changes);
      await recordBookingAudit(
        manager,
        audit,
        'tour.ageRules',
        { id, code: String(tour.publicId) },
        fields,
      );
    });
  }

  async softDeleteMany(ids: string[], deletedBy: string, processId?: string) {
    return this.dataSource.transaction(async (manager) => {
      const audit = staffBookingAudit(deletedBy, new Date(), processId);
      const result = await manager
        .createQueryBuilder()
        .update(TourEntity)
        .set({ deletedAt: () => 'CURRENT_TIMESTAMP', deletedBy })
        .whereInIds(ids)
        .andWhere({ deletedAt: IsNull() })
        .returning(['id', 'publicId'])
        .execute();

      for (const row of result.raw as { id: string; public_id: number }[]) {
        await recordBookingAudit(manager, audit, 'tour.delete', {
          id: row.id,
          code: String(row.public_id),
        });
      }

      return result.affected ?? 0;
    });
  }

  withCreateKey<TResult>(
    scope: CreateScope,
    input: object,
    create: (manager: EntityManager) => Promise<TResult>,
  ) {
    if (scope.key === undefined) {
      return this.dataSource.transaction(create);
    }

    return runIdempotentCreate(this.dataSource.manager, scope, input, create);
  }

  async create(baseSlug: string, draftPage: TourPage, manager: EntityManager) {
    const id = randomUUID();

    for (let index = 1; index <= 10_000; index += 1) {
      const suffix = index === 1 ? '' : `-${index}`;
      const slug = `${baseSlug.slice(0, TOUR_PAGE_LIMITS.slug - suffix.length).replace(/-+$/, '')}${suffix}`;

      if (reservedTourSlugs.has(slug)) {
        continue;
      }

      const { raw } = await manager
        .createQueryBuilder()
        .insert()
        .into(TourEntity)
        .values({ id, slug })
        .orIgnore()
        .returning('id')
        .execute();

      if (!raw.length) {
        continue;
      }

      await manager.insert(TourLocaleEntity, {
        tourId: id,
        locale: 'vi',
        version: '1',
        draftPage,
      });

      return this.get(id, 'vi', manager);
    }

    throw new ConflictException('TOUR_SLUG_UNAVAILABLE');
  }

  async write(
    id: string,
    locale: TourLocale,
    version: number,
    draftPage: TourPage,
    publish: boolean,
    audit: BookingAuditContext | undefined,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const tour = await manager.findOne(TourEntity, {
        select: { id: true, publicId: true },
        where: { id },
        lock: { mode: 'pessimistic_read' },
      });

      if (!tour) {
        throw new NotFoundException('Tour not found');
      }

      const [previous] = publish
        ? await manager.query<{ page: TourPage | null }[]>(
            `SELECT published_page AS page FROM tour_locales
         WHERE tour_id=$1 AND locale IN ($2,'vi') AND published_page IS NOT NULL ORDER BY locale=$2 DESC LIMIT 1`,
            [id, locale],
          )
        : [];

      const publication = publish
        ? { publishedPage: draftPage, publishedAt: () => 'CURRENT_TIMESTAMP' }
        : {};

      let written = false;

      if (version === 0) {
        const { raw } = await manager
          .createQueryBuilder()
          .insert()
          .into(TourLocaleEntity)
          .values({
            tourId: id,
            locale,
            version: '1',
            draftPage,
            ...publication,
          })
          .orIgnore()
          .returning('version')
          .execute();

        written = raw.length === 1;
      } else if (version < maxUnsignedInteger) {
        const result = await manager
          .createQueryBuilder()
          .update(TourLocaleEntity)
          .set({ version: String(version + 1), draftPage, ...publication })
          .where('tour_id = :id AND locale = :locale AND version = :version', {
            id,
            locale,
            version,
          })
          .execute();

        written = result.affected === 1;
      }

      if (!written) {
        throw new ConflictException('TOUR_PAGE_CHANGED');
      }

      if (
        publish &&
        !isDeepStrictEqual(
          bookingItinerary(previous?.page ?? null),
          bookingItinerary(draftPage),
        )
      ) {
        const owners = await manager.query<
          { id: string; code: string; customerUserId: string }[]
        >(
          `SELECT booking.id,${bookingCode} AS code,booking.data->>'customerUserId' AS "customerUserId"
           FROM bookings booking JOIN departures departure ON departure.id=booking.departure_id
           WHERE departure.tour_id=$1 AND departure.operation_status IN ('preparing','gathering')
             AND booking.status='confirmed' AND booking.data->>'customerUserId'<>''
             AND CASE WHEN booking.data->>'customerLocale'='en' AND EXISTS (
               SELECT 1 FROM tour_locales t WHERE t.tour_id=$1 AND t.locale='en' AND t.published_page IS NOT NULL
             ) THEN 'en' ELSE 'vi' END=$2
             FOR UPDATE OF booking`,
          [id, locale],
        );

        for (const booking of owners) {
          await notifyBookingOwner(manager, booking, {
            type: 'DEPARTURE_ITINERARY_CHANGED',
            occurredAt: audit?.occurredAt ?? new Date(),
            occurrenceId: [booking.id, id, locale, version + 1].join(':'),
            targetKind: 'CUSTOMER_MEETING',
            processId: audit?.processId,
          });
        }
      }

      if (audit) {
        await recordBookingAudit(
          manager,
          audit,
          publish ? 'tour.publish' : 'tour.draft',
          { id, code: String(tour.publicId) },
          [
            { name: 'locale', after: locale },
            { name: 'version', after: String(version + 1) },
          ],
        );
      }

      return this.get(id, locale, manager);
    });
  }

  listPublic(locale: TourLocale) {
    return this.dataSource.query<PublicTourCardRow[]>(
      `SELECT tour.slug, tour.public_id AS "publicId", jsonb_build_object(
         'title', content.published_page->'title',
         'locationLabel', content.published_page->'locationLabel',
         'cardTitle', content.published_page->'cardTitle',
         'cardProperties', content.published_page->'cardProperties',
         'images', content.published_page->'images',
         'coverImage', content.published_page->'coverImage'
       ) AS page, (
         SELECT min(departure.price_vnd) FROM departures AS departure
         WHERE departure.tour_id = tour.id AND ${eligiblePublicDeparture}
       ) AS "fromPriceVnd"
       FROM tour_locales AS content JOIN tours AS tour ON tour.id = content.tour_id
       WHERE content.locale = $1 AND content.published_page IS NOT NULL AND tour.deleted_at IS NULL
       ORDER BY tour.sort_order`,
      [locale],
    );
  }

  async getPublic(identifier: string | number, locale: TourLocale) {
    const field = typeof identifier === 'number' ? 'public_id' : 'slug';
    const [tour] = await this.dataSource.query<PublicTourRow[]>(
      `SELECT tour.slug, tour.public_id AS "publicId", content.published_page AS page, ${guestAgeFields},
        (SELECT jsonb_object_agg(locale, published_page->>'title')
         FROM tour_locales WHERE tour_id = tour.id AND published_page IS NOT NULL) AS "publishedTitles",
        ${upcomingDepartures(true)}
       FROM tour_locales AS content JOIN tours AS tour ON tour.id = content.tour_id
       WHERE content.locale = $1 AND tour.${field} = $2 AND content.published_page IS NOT NULL
         AND tour.deleted_at IS NULL`,
      [locale, identifier, this.clock.now()],
    );

    return tour;
  }
}
