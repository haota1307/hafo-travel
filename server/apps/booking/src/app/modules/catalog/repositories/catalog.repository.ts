import { getProcessId } from '@common/utils/string.util';
import { isDeepStrictEqual } from 'node:util';
import { bookingItinerary } from '@booking/catalog/mappers/public-tour.mapper';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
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
} from '@common/constants/tour.constants';
import type {
  AgePolicy,
  GroupTourQuery,
  TourReference,
  PublicDepartureQuote,
  PublicTourFilters,
  PublicTourReviewsResponse,
  PublicTourReviewsQuery,
  PublicTourSearchOptions,
  TourAgePolicySource,
  UpdateTourGuestAgeRulesRequest,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import {
  publicTourPath,
  tourSlugCandidates,
} from '@booking/catalog/domain/tour-slug';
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

const requestedDraft = `CASE WHEN $1 = 'en' THEN en.draft_page ELSE vi.draft_page END`;

const publishedTours = `
  SELECT tour.id, tour.slug, tour.public_id, tour.sort_order, content.published_page
  FROM tour_locales AS content
  JOIN tours AS tour ON tour.id = content.tour_id
  WHERE content.locale = $1
    AND content.published_page IS NOT NULL
    AND tour.deleted_at IS NULL`;

function foldText(field: string) {
  return String.raw`lower(translate(regexp_replace(normalize(${field}, NFD), U&'[\0300-\036F]', '', 'g'), 'Đđ', 'dd'))`;
}

const activeDestinations = `
  SELECT link.tour_id, d.id, CASE WHEN $1 = 'en' THEN d.name_en ELSE d.name_vi END AS name
  FROM tour_destinations link
  JOIN destinations d ON d.id = link.destination_id
  WHERE link.locale = $1 AND link.published AND d.active`;

const tourNames = `
  SELECT published_page->>'title' AS label, true AS title
  UNION ALL SELECT string_agg(line, ' '), true
    FROM jsonb_array_elements_text(NULLIF(published_page->'cardTitle','null'::jsonb)) AS line
  UNION ALL SELECT published_page->>'locationLabel', false
  UNION ALL SELECT name, false FROM active WHERE tour_id=published.id`;

const matchedPublicTours = `WITH published AS (${publishedTours}), active AS (${activeDestinations}), matched AS (
         SELECT * FROM published
         WHERE ($4::text = '' OR EXISTS (
           SELECT 1 FROM (${tourNames}) AS names
           WHERE strpos(${foldText('label')}, ${foldText('$4')}) > 0
         ))
         AND (cardinality($5::uuid[]) = 0 OR EXISTS (
           SELECT 1 FROM active WHERE tour_id=published.id AND id=ANY($5)
         ))
         AND ($6::int IS NULL OR (published_page->>'durationDays')::int = $6)
       )`;

function linkedPage(page: string, published: boolean) {
  return `(${page}) || jsonb_build_object('destinationIds', ARRAY(
    SELECT destination_id FROM tour_destinations
    WHERE tour_id = tour.id AND locale = $1 AND published = ${published}
    ORDER BY position
  ))`;
}

const summaryTitle = `COALESCE(NULLIF((${requestedDraft})->>'title', ''), vi.draft_page->>'title', tour.slug)`;
const summaryLocation = `COALESCE(NULLIF((${requestedDraft})->>'locationLabel', ''), vi.draft_page->>'locationLabel', '')`;
const summaryFields = `
  tour.id,
  tour.slug,
  ${summaryTitle} AS title,
  ${summaryLocation} AS "locationLabel",
  COALESCE((${requestedDraft})->>'durationDays', vi.draft_page->>'durationDays')::integer AS "durationDays",
  (CASE WHEN (${requestedDraft})->>'durationDays' IS NOT NULL
    THEN (${requestedDraft})->>'durationNights'
    ELSE vi.draft_page->>'durationNights'
  END)::integer AS "durationNights",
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

function publicTourOrder(sort?: string) {
  switch (sort) {
    case 'price-asc':
      return '"fromPriceVnd" ASC NULLS LAST';
    case 'price-desc':
      return '"fromPriceVnd" DESC NULLS LAST';
    case 'soonest':
      return 'nearest ASC NULLS LAST';
    case 'rating-desc':
      return '"averageRating" DESC NULLS LAST';
    default:
      return 'available DESC NULLS LAST, featured, nearest';
  }
}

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
  durationNights: number | null;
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

type TourAgeSelection = Pick<
  UpdateTourGuestAgeRulesRequest,
  'guestAgeRules' | 'agePolicyId'
>;

type GuestAgeRow = Pick<TourEntity, 'childMinAge' | 'adultMinAge'>;

export type TourDetailRow = TourSummaryRow &
  GuestAgeRow & {
    agePolicySource: TourEntity['agePolicySource'];
    currentAgePolicy: AgePolicy | null;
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
    | 'durationDays'
    | 'durationNights'
    | 'cardTitle'
    | 'cardProperties'
    | 'images'
    | 'coverImage'
  >;
  fromPriceVnd: string | null;
  departureId: string | null;
  departureDate: string | null;
  averageRating: number | null;
  reviewCount: number;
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

  async publicReviews(
    { slug, rating, sort, after, hasImages }: PublicTourReviewsQuery,
    locale: TourLocale,
    limit: number,
  ) {
    const [result] = await this.dataSource.query<PublicTourReviewsResponse[]>(
      `WITH published AS (${publishedTours}), reviews AS (
        SELECT r.id, r.customer_user_id AS "customerUserId", r.rating, r.comment, r.images, r.reply, r.created_at AS "createdAt",
          CASE $4::text WHEN 'highest' THEN r.rating WHEN 'lowest' THEN -r.rating ELSE 0 END AS priority
        FROM public_tour_reviews r JOIN published p ON p.id=r.tour_id WHERE p.slug=$2
      )
      SELECT jsonb_build_object(
        'total',count(*),'average',avg(rating),
        'distribution',ARRAY[count(*) FILTER (WHERE rating=1),count(*) FILTER (WHERE rating=2),
          count(*) FILTER (WHERE rating=3),count(*) FILTER (WHERE rating=4),count(*) FILTER (WHERE rating=5)]
      ) AS summary,
      (SELECT coalesce(jsonb_agg(item),'[]') FROM (
        SELECT id,"customerUserId",rating,comment,images,reply,"createdAt" FROM reviews
        WHERE ($3::int IS NULL OR rating=$3)
          AND (NOT $7::boolean OR images <> '[]')
          AND ($5::uuid IS NULL OR (priority,"createdAt",id) < (
            SELECT priority,"createdAt",id FROM reviews WHERE id=$5
          ))
        ORDER BY priority DESC,"createdAt" DESC,id DESC LIMIT $6
      ) item) AS items
      FROM reviews HAVING EXISTS (SELECT 1 FROM published WHERE slug=$2)`,
      [locale, slug, rating, sort, after, limit, hasImages ?? false],
    );

    return result;
  }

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
      `SELECT ${summaryFields},
        ${linkedPage(requestedDraft, false)} AS "draftPage",
        ${guestAgeFields},
        ${upcomingDepartures()},
        tour.age_policy_source AS "agePolicySource",
        (SELECT jsonb_build_object(
           'id', id, 'name', name, 'childMinAge', child_min_age, 'adultMinAge', adult_min_age,
           'active', active, 'isDefault', is_default
         ) FROM age_policies WHERE id = tour.age_policy_id) AS "currentAgePolicy",
        tour.public_id AS "publicId",
        (CASE WHEN $1 = 'en' THEN en.published_page ELSE vi.published_page END)->>'title' AS "publishedTitle"
       ${tourSummaries}
       WHERE tour.id = $2 AND tour.deleted_at IS NULL`,
      [locale, id],
    );

    return tour;
  }

  private async activeAgePolicy(manager: EntityManager, id?: string) {
    if (!id) {
      await manager.query(
        "SELECT pg_advisory_xact_lock_shared(hashtext('age_policies.default'))",
      );
    }

    const [policy] = await manager.query<TourAgePolicySource[]>(
      `SELECT id, name, child_min_age AS "childMinAge", adult_min_age AS "adultMinAge"
       FROM age_policies WHERE active AND ${id ? 'id = $1' : 'is_default'} FOR SHARE`,
      id ? [id] : [],
    );

    if (!policy) {
      throw new ConflictException('AGE_POLICY_INACTIVE');
    }

    return policy;
  }

  async updateGuestAgeRules(
    id: string,
    {
      guestAgeRules,
      agePolicyId,
      useDefaultAgePolicy,
      unlinkAgePolicy,
    }: Omit<UpdateTourGuestAgeRulesRequest, 'id' | 'actorUserId'>,
    audit: BookingAuditContext,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const tour = await manager.findOne(TourEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!tour) {
        throw new NotFoundException('Tour not found');
      }

      const source =
        useDefaultAgePolicy || agePolicyId
          ? await this.activeAgePolicy(manager, agePolicyId)
          : unlinkAgePolicy
            ? null
            : tour.agePolicySource;
      const { childMinAge, adultMinAge } = guestAgeRules ?? source ?? tour;
      const changes = {
        childMinAge,
        adultMinAge,
        agePolicyId: source?.id ?? null,
        agePolicySource: source,
      };
      const fields = (['childMinAge', 'adultMinAge', 'agePolicyId'] as const)
        .filter((name) => tour[name] !== changes[name])
        .map((name) => ({
          name,
          before: tour[name]?.toString(),
          after: changes[name]?.toString(),
        }));
      const result = {
        guestAgeRules: { childMinAge, adultMinAge },
        agePolicySource: source ?? undefined,
      };

      if (!fields.length && isDeepStrictEqual(source, tour.agePolicySource)) {
        return result;
      }

      await manager.update(TourEntity, { id }, changes);
      await recordBookingAudit(
        manager,
        audit,
        'tour.ageRules',
        { id, code: String(tour.publicId) },
        fields.length ? fields : [{ name: 'agePolicySource' }],
      );

      return result;
    });
  }

  async softDeleteMany(ids: string[], deletedBy: string, processId?: string) {
    return this.dataSource.transaction(async (manager) => {
      const audit = staffBookingAudit(deletedBy, new Date(), processId);
      const result = await manager
        .createQueryBuilder()
        .update(TourEntity)
        .set({
          deletedAt: () => 'CURRENT_TIMESTAMP',
          deletedBy,
          agePolicyId: null,
          agePolicySource: null,
        })
        .whereInIds(ids)
        .andWhere({ deletedAt: IsNull() })
        .returning(['id', 'publicId'])
        .execute();

      for (const row of result.raw as { id: string; public_id: number }[]) {
        await manager.query(
          `INSERT INTO tour_knowledge_outbox(slug,locale,removed,process_id)
SELECT t.slug,l.locale,true,$2 FROM tours t JOIN tour_locales l ON l.tour_id=t.id WHERE t.id=$1 AND l.published_page IS NOT NULL`,
          [row.id, audit.processId],
        );
        await recordBookingAudit(manager, audit, 'tour.delete', {
          id: row.id,
          code: String(row.public_id),
        });
      }

      await manager.query(
        'DELETE FROM tour_destinations WHERE tour_id = ANY($1::uuid[])',
        [ids],
      );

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

  private async setDestinations(
    manager: EntityManager,
    id: string,
    locale: TourLocale,
    destinationIds: string[],
    publish: boolean,
  ) {
    if (destinationIds.length) {
      const available = await manager.query<{ id: string }[]>(
        `SELECT id FROM destinations
          WHERE id = ANY($1::uuid[]) AND (active OR EXISTS (
            SELECT 1 FROM tour_destinations
            WHERE tour_id = $2 AND locale = $3 AND NOT published
              AND destination_id = destinations.id
          )) FOR SHARE`,
        [destinationIds, id, locale],
      );

      if (available.length !== destinationIds.length) {
        throw new BadRequestException('TOUR_DESTINATION_INVALID');
      }
    }

    await manager.query(
      'DELETE FROM tour_destinations WHERE tour_id = $1 AND locale = $2 AND ($3 OR NOT published)',
      [id, locale, publish],
    );

    if (destinationIds.length) {
      await manager.query(
        `INSERT INTO tour_destinations (tour_id, locale, published, destination_id, position)
         SELECT $1, $2, state, destination, ordinal
         FROM unnest($3::uuid[]) WITH ORDINALITY AS stops(destination, ordinal)
         CROSS JOIN unnest($4::boolean[]) AS state`,
        [id, locale, destinationIds, publish ? [false, true] : [false]],
      );
    }
  }

  async create(
    draftPage: TourPage,
    manager: EntityManager,
    { agePolicyId, guestAgeRules }: TourAgeSelection,
  ) {
    const id = randomUUID();
    const source = agePolicyId
      ? await this.activeAgePolicy(manager, agePolicyId)
      : null;
    const rules = guestAgeRules ?? source;

    for (const slug of tourSlugCandidates(draftPage.title)) {
      const { raw } = await manager
        .createQueryBuilder()
        .insert()
        .into(TourEntity)
        .values({
          id,
          slug,
          childMinAge: rules?.childMinAge,
          adultMinAge: rules?.adultMinAge,
          agePolicyId: source?.id ?? null,
          agePolicySource: source,
        })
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

      await this.setDestinations(
        manager,
        id,
        'vi',
        draftPage.destinationIds,
        false,
      );

      return this.get(id, 'vi', manager);
    }

    throw new ConflictException('TOUR_SLUG_UNAVAILABLE');
  }

  private async previousPublishedPage(
    manager: EntityManager,
    id: string,
    locale: TourLocale,
  ) {
    const rows = await manager.query<{ page: TourPage }[]>(
      `SELECT published_page AS page
       FROM tour_locales
       WHERE tour_id = $1
         AND locale IN ($2, 'vi')
         AND published_page IS NOT NULL
       ORDER BY locale = $2 DESC
       LIMIT 1`,
      [id, locale],
    );

    return rows.at(0)?.page ?? null;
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

      const previous = publish
        ? await this.previousPublishedPage(manager, id, locale)
        : null;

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

      await this.setDestinations(
        manager,
        id,
        locale,
        draftPage.destinationIds,
        publish,
      );

      if (publish) {
        await manager.query(
          'INSERT INTO tour_knowledge_outbox(slug,locale,removed,process_id) SELECT slug,$2,false,$3 FROM tours WHERE id=$1',
          [id, locale, audit?.processId ?? getProcessId()],
        );
      }

      if (
        publish &&
        !isDeepStrictEqual(
          bookingItinerary(previous),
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

  tourProfiles(locale: TourLocale, choices: TourReference[]) {
    return this.dataSource.query<
      {
        slug: string;
        publicId: number;
        page: TourPage;
        reviewCount: number;
        averageRating: number | null;
        departure: TourDepartureRow | null;
      }[]
    >(
      `WITH published AS (${publishedTours})
       SELECT tour.slug, tour.public_id AS "publicId", tour.published_page AS page,
         ratings.*, CASE WHEN departure.id IS NOT NULL THEN jsonb_build_object(
           'id', departure.id, 'code', ${departureCode}, 'departureDate', ${departureDateText},
           'priceVnd', departure.price_vnd::text, 'childPriceVnd', departure.child_price_vnd::text,
           'infantPriceVnd', departure.infant_price_vnd::text,
           'remainingSeats', greatest(0, departure.capacity - seats."heldSeats" - seats."confirmedSeats")
         ) END AS departure
       FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS choice(item, position)
       JOIN published tour ON tour.slug = choice.item->>'slug'
       LEFT JOIN departures departure ON departure.tour_id = tour.id
         AND departure.id = (choice.item->>'departureId')::uuid AND ${eligiblePublicDeparture}
       LEFT JOIN LATERAL (${departureSeatsAt('$3::timestamptz')}) AS seats ON departure.id IS NOT NULL
       CROSS JOIN LATERAL (
         SELECT avg(rating)::float8 AS "averageRating", count(*)::int AS "reviewCount"
         FROM public_tour_reviews WHERE tour_id = tour.id
       ) ratings
       ORDER BY choice.position`,
      [locale, JSON.stringify(choices), this.clock.now()],
    );
  }

  async compareGroupTours(
    {
      locale,
      filters,
      adultCount,
      childCount,
      infantCount,
      maxTotal,
    }: GroupTourQuery,
    today: string,
  ) {
    const order =
      filters?.sort === 'soonest'
        ? '"departureDate", "totalVnd"'
        : '"totalVnd", "departureDate"';
    const rows = await this.dataSource.query<
      (Omit<
        PublicDepartureQuote,
        'publicPath' | 'adultCount' | 'childCount' | 'infantCount'
      > & { publicId: number })[]
    >(
      `${matchedPublicTours}, candidates AS (
        SELECT tour.slug, tour.public_id AS "publicId", COALESCE(tour.published_page->>'title',tour.slug) AS title,
          departure.id AS "departureId", ${departureCode} AS "departureCode", ${departureDateText} AS "departureDate",
          departure.price_vnd::float8 AS "priceVnd", departure.child_price_vnd::float8 AS "childPriceVnd",
          departure.infant_price_vnd::float8 AS "infantPriceVnd",
          (departure.capacity - seats."heldSeats" - seats."confirmedSeats")::int AS "remainingSeats",
          (departure.price_vnd * $2::bigint + COALESCE(departure.child_price_vnd,0) * $3::bigint
             + COALESCE(departure.infant_price_vnd,0) * $9::bigint)::float8 AS "totalVnd"
        FROM matched tour JOIN departures departure ON departure.tour_id = tour.id
        CROSS JOIN LATERAL (${departureSeatsAt('$11::timestamptz')}) AS seats
        WHERE ${eligiblePublicDeparture} AND departure.departure_date > $12::date
          AND ($7::date IS NULL OR departure.departure_date >= $7)
          AND ($8::date IS NULL OR departure.departure_date <= $8)
          AND ($3 = 0 OR departure.child_price_vnd IS NOT NULL)
          AND ($9 = 0 OR departure.infant_price_vnd IS NOT NULL)
      ), ranked AS (
        SELECT *, row_number() OVER (PARTITION BY slug ORDER BY ${order}, "departureId") AS position
        FROM candidates WHERE "remainingSeats" >= $2 + $3 + $9 AND "totalVnd" <= $10
      )
      SELECT * FROM ranked ORDER BY (position = 1) DESC, ${order}, slug, "departureId" LIMIT 3`,
      [
        locale,
        adultCount,
        childCount,
        filters?.q ?? '',
        filters?.destinationIds ?? [],
        filters?.durationDays ?? null,
        filters?.departureFrom ?? null,
        filters?.departureTo ?? null,
        infantCount,
        maxTotal,
        this.clock.now(),
        today,
      ],
    );

    return rows.map(({ publicId, ...quote }) => ({
      ...quote,
      publicPath: publicTourPath(publicId, quote.slug, quote.title),
      adultCount,
      childCount,
      infantCount,
      childPriceVnd: quote.childPriceVnd ?? undefined,
      infantPriceVnd: quote.infantPriceVnd ?? undefined,
    }));
  }

  async listPublic(
    locale: TourLocale,
    page?: number,
    filters?: PublicTourFilters,
  ) {
    const limit = 12;
    const order = publicTourOrder(filters?.sort);
    const requireTrip =
      filters?.departureFrom !== undefined ||
      filters?.departureTo !== undefined ||
      filters?.minPrice !== undefined ||
      filters?.maxPrice !== undefined ||
      filters?.availableOnly;
    const [result] = await this.dataSource.query<
      { items: PublicTourCardRow[]; total: number }[]
    >(
      `${matchedPublicTours}, ratings AS (
         SELECT tour_id, avg(rating) AS "averageRating", count(*) AS "reviewCount"
         FROM public_tour_reviews GROUP BY tour_id
       ), results AS (
         SELECT tour.*, trip.*, ratings."averageRating", COALESCE(ratings."reviewCount", 0) AS "reviewCount",
           CASE WHEN trip.available THEN array_position($13::text[], tour.slug) END AS featured
         FROM matched AS tour
         LEFT JOIN ratings ON ratings.tour_id=tour.id
         ${requireTrip ? 'INNER' : 'LEFT'} JOIN LATERAL (
           SELECT min(departure.price_vnd) OVER () AS "fromPriceVnd",
             min(departure.departure_date) OVER () AS nearest,
             bool_or(stock.available) OVER () AS available, departure.id AS "departureId",
             ${departureDateText} AS "departureDate"
           FROM departures AS departure
           CROSS JOIN LATERAL (${departureSeatsAt('$11::timestamptz')}) AS seats
           CROSS JOIN LATERAL (
             SELECT departure.capacity > seats."heldSeats" + seats."confirmedSeats" AS available
           ) AS stock
           WHERE departure.tour_id = tour.id AND ${eligiblePublicDeparture}
             AND ($7::date IS NULL OR departure.departure_date >= $7)
             AND ($8::date IS NULL OR departure.departure_date <= $8)
             AND ($9::bigint IS NULL OR departure.price_vnd >= $9)
             AND ($10::bigint IS NULL OR departure.price_vnd <= $10)
             AND (NOT $12::boolean OR stock.available)
           ORDER BY ${filters?.sort === 'soonest' ? 'departure.departure_date,' : ''}
             departure.price_vnd, stock.available DESC, departure.departure_date, departure.code_number
           LIMIT 1
         ) AS trip ON true
         WHERE ($14::int IS NULL OR ratings."averageRating" >= $14)
       ), cards AS (
         SELECT row_number() OVER (ORDER BY ${order}, sort_order, id) AS position,
           tour.slug, tour.public_id AS "publicId", jsonb_build_object(
           'title', tour.published_page->'title',
           'locationLabel', tour.published_page->'locationLabel',
           'durationDays', tour.published_page->'durationDays',
           'durationNights', tour.published_page->'durationNights',
           'cardTitle', tour.published_page->'cardTitle',
           'cardProperties', tour.published_page->'cardProperties',
           'images', tour.published_page->'images',
           'coverImage', tour.published_page->'coverImage'
         ) AS page, "fromPriceVnd"::text, "departureId", "departureDate", "averageRating", "reviewCount"
         FROM results AS tour ORDER BY position LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::int FROM results) AS total,
         COALESCE(jsonb_agg(cards ORDER BY position), '[]'::jsonb) AS items
       FROM cards`,
      [
        locale,
        page ? limit : null,
        page ? (page - 1) * limit : 0,
        filters?.q ?? '',
        filters?.destinationIds ?? [],
        filters?.durationDays ?? null,
        filters?.departureFrom ?? null,
        filters?.departureTo ?? null,
        filters?.minPrice ?? null,
        filters?.maxPrice ?? null,
        this.clock.now(),
        filters?.availableOnly ?? false,
        filters?.featuredSlugs ?? [],
        filters?.minRating ?? null,
      ],
    );

    return result;
  }

  async searchOptions(
    locale: TourLocale,
    q?: string,
  ): Promise<PublicTourSearchOptions> {
    if (q) {
      const [suggestions] = await this.dataSource.query<
        Pick<PublicTourSearchOptions, 'titles' | 'locations'>[]
      >(
        `WITH published AS (${publishedTours}), active AS (${activeDestinations}), suggestions AS (
           SELECT DISTINCT label,title FROM published CROSS JOIN LATERAL (${tourNames}) AS names
           WHERE strpos(${foldText('label')},${foldText('$2::text')}) > 0
         )
         SELECT ARRAY(SELECT label FROM suggestions WHERE title ORDER BY label LIMIT 5) AS titles,
           ARRAY(SELECT label FROM suggestions WHERE NOT title ORDER BY label LIMIT 5) AS locations`,
        [locale, q],
      );

      return { ...suggestions, destinations: [], durations: [] };
    }

    const [options] = await this.dataSource.query<
      Pick<PublicTourSearchOptions, 'destinations' | 'durations'>[]
    >(
      `WITH published AS (${publishedTours}), active AS (${activeDestinations})
       SELECT ARRAY(
         SELECT DISTINCT (published_page->>'durationDays')::int FROM published
         WHERE published_page->>'durationDays' IS NOT NULL ORDER BY 1
       ) AS durations, COALESCE(jsonb_agg(options ORDER BY name,id),'[]'::jsonb) AS destinations
       FROM (SELECT DISTINCT active.id, name FROM active JOIN published ON published.id=active.tour_id) AS options`,
      [locale],
    );

    return { ...options, titles: [], locations: [] };
  }

  async getPublic(identifier: string | number, locale: TourLocale) {
    const field = typeof identifier === 'number' ? 'public_id' : 'slug';
    const [tour] = await this.dataSource.query<PublicTourRow[]>(
      `SELECT tour.slug,
        tour.public_id AS "publicId",
        ${linkedPage('content.published_page', true)} AS page,
        ${guestAgeFields},
        (SELECT jsonb_object_agg(locale, published_page->>'title')
         FROM tour_locales WHERE tour_id = tour.id AND published_page IS NOT NULL) AS "publishedTitles",
        ${upcomingDepartures(true)}
       FROM tour_locales AS content
       JOIN tours AS tour ON tour.id = content.tour_id
       WHERE content.locale = $1
         AND tour.${field} = $2
         AND content.published_page IS NOT NULL
         AND tour.deleted_at IS NULL`,
      [locale, identifier, this.clock.now()],
    );

    return tour;
  }
}
