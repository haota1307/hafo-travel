import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  TOUR_BULK_DELETE_LIMIT,
  TOUR_SORT_FIELDS,
} from '@common/constants/tour.constants';
import type {
  BulkDeleteToursRequest,
  CreateTourRequest,
  PublicTourDetail,
  PublicTourListQuery,
  PublicTourListResponse,
  PublicTourRequest,
  TourDetail,
  TourGuestAgeRules,
  TourListQuery,
  TourLocaleRequest,
  TourPage,
  TourSummary,
  UpdateTourGuestAgeRulesRequest,
  WriteTourPageRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  locales,
  maxTourSlugLength,
  maxUnsignedInteger,
  tourSlugPattern,
  type TourLocale,
} from '@booking/catalog/catalog.constants';
import {
  normalizeTitle,
  normalizeTourPage,
  requireBookingId,
  requireListRange,
  requireListSort,
  requireTourDuration,
  requireTourLocale,
} from '@booking/catalog/catalog.validation';
import {
  CatalogRepository,
  type TourDepartureRow,
  type TourDetailRow,
  type TourSummaryRow,
} from '@booking/catalog/repositories/catalog.repository';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';

function toTourSlug(title: string) {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function publicTourPath(publicId: number, slug: string, title: string | null) {
  const localizedSlug = toTourSlug(title ?? '')
    .slice(0, maxTourSlugLength)
    .replace(/-+$/, '');

  return `/retreats/${localizedSlug || slug}-${publicId}`;
}

function mapTour(row: TourSummaryRow): TourSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    locationLabel: row.locationLabel,
    durationDays: row.durationDays ?? undefined,
    locales: locales.map((locale) => ({
      locale,
      version: Number(row[`${locale}Version`] ?? 0),
      publishedAt: row[`${locale}PublishedAt`]?.toISOString(),
      hasUnpublishedChanges: row[`${locale}HasChanges`],
    })),
  };
}

function mapDepartures(rows: TourDepartureRow[]) {
  const departures = rows.map(
    ({ priceVnd, childPriceVnd, infantPriceVnd, ...departure }) => ({
      ...departure,
      priceVnd: Number(priceVnd),
      childPriceVnd: childPriceVnd === null ? undefined : Number(childPriceVnd),
      infantPriceVnd:
        infantPriceVnd === null ? undefined : Number(infantPriceVnd),
    }),
  );
  const fromPriceVnd = departures.reduce<number | undefined>(
    (minimum, { priceVnd }) =>
      minimum === undefined ? priceVnd : Math.min(minimum, priceVnd),
    undefined,
  );

  return { departures, fromPriceVnd };
}

function mapGuestAgeRules({
  childMinAge,
  adultMinAge,
}: Pick<TourDetailRow, 'childMinAge' | 'adultMinAge'>):
  TourGuestAgeRules | undefined {
  if (childMinAge === null || adultMinAge === null) {
    return undefined;
  }

  return { childMinAge, adultMinAge };
}

function mapTourDetail(row: TourDetailRow, locale: TourLocale): TourDetail {
  return {
    tour: mapTour(row),
    locale,
    version: Number(row[`${locale}Version`] ?? 0),
    page: row.draftPage ?? undefined,
    publicPath: row[`${locale}PublishedAt`]
      ? publicTourPath(row.publicId, row.slug, row.publishedTitle)
      : undefined,
    guestAgeRules: mapGuestAgeRules(row),
    ...mapDepartures(row.departures),
  };
}

function publicTourPage(page: TourPage): TourPage {
  const { layout } = page;

  if (!layout) {
    return page;
  }

  const blocks = layout.blocks.filter(({ hidden }) => !hidden);
  const visible = new Set(blocks.map(({ kind }) => kind));

  return {
    ...page,
    about: visible.has('about') ? page.about : [],
    included: visible.has('included') ? page.included : [],
    special: visible.has('special') ? page.special : [],
    program: visible.has('full-program') ? page.program : undefined,
    itinerary: visible.has('full-program') ? page.itinerary : [],
    schedule: visible.has('daily-schedule') ? page.schedule : [],
    scheduleDescription: visible.has('daily-schedule')
      ? page.scheduleDescription
      : [],
    food: visible.has('food') ? page.food : undefined,
    team: visible.has('team') ? page.team : [],
    meeting: visible.has('location') ? page.meeting : undefined,
    excluded: visible.has('excluded') ? page.excluded : [],
    relatedSlugs: layout.relatedHidden ? [] : page.relatedSlugs,
    layout: { ...layout, blocks },
  };
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly media: TourMediaService,
  ) {}

  async list({
    locale,
    page = 1,
    limit = 10,
    search = '',
    status,
    sortBy,
    sortOrder,
  }: TourListQuery) {
    requireListRange(page, limit, search);

    if (status !== undefined && status !== 'draft' && status !== 'published') {
      throw new BadRequestException('Invalid tour status');
    }

    const sort = requireListSort(TOUR_SORT_FIELDS, sortBy, sortOrder);
    const { items, ...counts } = await this.catalog.list({
      locale: requireTourLocale(locale),
      page,
      limit,
      search: search.trim(),
      status,
      ...sort,
    });

    return { items: items.map(mapTour), ...counts };
  }

  async get({ id, locale: value }: TourLocaleRequest) {
    const locale = requireTourLocale(value);
    const tour = await this.catalog.get(requireBookingId(id), locale);

    if (!tour) {
      throw new NotFoundException('Tour not found');
    }

    return mapTourDetail(tour, locale);
  }

  async updateGuestAgeRules({
    id,
    guestAgeRules,
    clearGuestAgeRules,
  }: UpdateTourGuestAgeRulesRequest) {
    if (
      (guestAgeRules && clearGuestAgeRules) ||
      (!guestAgeRules && !clearGuestAgeRules)
    ) {
      throw new BadRequestException(
        'Provide tour guest age rules or clear them',
      );
    }
    if (
      guestAgeRules &&
      (!Number.isInteger(guestAgeRules.childMinAge) ||
        !Number.isInteger(guestAgeRules.adultMinAge) ||
        guestAgeRules.childMinAge < 1 ||
        guestAgeRules.adultMinAge <= guestAgeRules.childMinAge ||
        guestAgeRules.adultMinAge > 0x7fffffff)
    ) {
      throw new BadRequestException('Invalid tour guest age rules');
    }

    await this.catalog.updateGuestAgeRules(
      requireBookingId(id),
      guestAgeRules ?? null,
    );

    return { guestAgeRules };
  }

  async bulkDelete({ ids = [], actorUserId }: BulkDeleteToursRequest) {
    if (
      !ids.length ||
      ids.length > TOUR_BULK_DELETE_LIMIT ||
      !actorUserId?.trim() ||
      actorUserId.length > 128
    ) {
      throw new BadRequestException('Invalid tour deletion');
    }

    const uniqueIds = [...new Set(ids.map(requireBookingId))];

    if (uniqueIds.length !== ids.length) {
      throw new BadRequestException('Duplicate tour IDs');
    }

    const deleted = await this.catalog.softDeleteMany(uniqueIds, actorUserId);

    return { deleted };
  }

  async create({
    title: name,
    locationLabel: destination,
    durationDays,
    actorUserId,
    idempotencyKey,
  }: CreateTourRequest): Promise<TourDetail> {
    if (idempotencyKey !== undefined && !actorUserId?.trim()) {
      throw new BadRequestException('Missing create actor');
    }

    const title = normalizeTitle(name);
    const locationLabel = normalizeTitle(destination);
    const days = requireTourDuration(durationDays);

    if (!title || !locationLabel) {
      throw new BadRequestException('Provide a tour title and destination');
    }

    const baseSlug = toTourSlug(title) || 'hanh-trinh';
    const introduction = `Gợi ý hành trình ${days} ngày khám phá ${locationLabel}. Lịch trình và trải nghiệm sẽ được trao đổi theo nhu cầu của bạn.`;
    const draft: TourPage = {
      title,
      description: introduction,
      headline: [title],
      locationLabel,
      durationDays: days,
      dates: 'Thời gian trao đổi khi tư vấn',
      guests: '',
      images: [],
      cardTitle: [title],
      cardProperties: [
        { label: locationLabel, detail: '' },
        { label: `${days} ngày`, detail: '' },
      ],
      about: [introduction],
      included: [],
      special: [],
      schedule: [],
      scheduleDescription: [],
      itinerary: Array.from({ length: days }, (_, index) => ({
        title: `Ngày ${index + 1}`,
        description: '',
      })),
      team: [],
      excluded: [],
      relatedSlugs: [],
    };

    return this.catalog.withCreateKey(
      { operation: 'tour.create', actorId: actorUserId, key: idempotencyKey },
      { title: name, locationLabel: destination, durationDays },
      async (manager) => {
        const tour = await this.catalog.create(baseSlug, draft, manager);

        return mapTourDetail(tour, 'vi');
      },
    );
  }

  async write(
    { id: value, locale: requestedLocale, version, page }: WriteTourPageRequest,
    publish: boolean,
    context: GrpcCallContext,
  ) {
    const id = requireBookingId(value);
    const locale = requireTourLocale(requestedLocale);

    if (
      !page ||
      version === undefined ||
      !Number.isInteger(version) ||
      version < 0 ||
      version > maxUnsignedInteger
    ) {
      throw new BadRequestException('Provide a tour page and expected version');
    }

    const current = await this.get({ id, locale });

    if (version !== current.version || (current.page?.layout && !page.layout)) {
      throw new ConflictException('TOUR_PAGE_CHANGED');
    }

    const normalized = normalizeTourPage(page);

    if (
      publish &&
      (!normalized.title ||
        !normalized.locationLabel ||
        !normalized.about.some(Boolean) ||
        (normalized.layout &&
          !normalized.layout.blocks.some(
            ({ kind, hidden }) => kind === 'about' && !hidden,
          )) ||
        (!normalized.coverImage && !normalized.images.length))
    ) {
      throw new BadRequestException('TOUR_PAGE_INCOMPLETE');
    }

    const values = await this.media.resolve(normalized, context);
    const updated = await this.catalog.write(
      id,
      locale,
      version,
      values,
      publish,
    );

    return mapTourDetail(updated, locale);
  }

  async listPublic({
    locale,
  }: PublicTourListQuery): Promise<PublicTourListResponse> {
    const items = await this.catalog.listPublic(requireTourLocale(locale));

    return {
      items: items.map(({ slug, publicId, page, fromPriceVnd }) => ({
        slug,
        publicPath: publicTourPath(publicId, slug, page.title),
        title: page.cardTitle?.some(Boolean) ? page.cardTitle : [page.title],
        properties: page.cardProperties?.some(
          ({ label, detail }) => label || detail,
        )
          ? page.cardProperties
          : [{ label: page.locationLabel, detail: '' }],
        image: page.coverImage ?? page.images?.[0],
        fromPriceVnd: fromPriceVnd === null ? undefined : Number(fromPriceVnd),
      })),
    };
  }

  async getPublic({
    slug,
    publicId,
    locale: requestedLocale,
  }: PublicTourRequest): Promise<PublicTourDetail> {
    if (
      publicId === undefined
        ? !slug ||
          slug.length > maxTourSlugLength ||
          !tourSlugPattern.test(slug)
        : !Number.isInteger(publicId) || publicId < 1 || publicId > 0x7fffffff
    ) {
      throw new NotFoundException('Tour not found');
    }

    const locale = requireTourLocale(requestedLocale);
    const tour = await this.catalog.getPublic(publicId ?? slug, locale);

    if (!tour) {
      throw new NotFoundException('Tour not found');
    }

    const publishedLocales = locales.filter(
      (value) => tour.publishedTitles[value] !== undefined,
    );
    const publicPaths = Object.fromEntries(
      publishedLocales.map((value) => [
        value,
        publicTourPath(
          tour.publicId,
          tour.slug,
          tour.publishedTitles[value] ?? null,
        ),
      ]),
    );

    return {
      slug: tour.slug,
      page: publicTourPage(tour.page),
      publishedLocales,
      publicPath: publicPaths[locale],
      publicPaths,
      guestAgeRules: mapGuestAgeRules(tour),
      ...mapDepartures(tour.departures),
    };
  }
}
