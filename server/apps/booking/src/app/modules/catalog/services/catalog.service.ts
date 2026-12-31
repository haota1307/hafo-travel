import { BookingClock } from '@booking/common/booking-clock';
import {
  bookingDate,
  bookingTotal,
} from '@booking/reservation/domain/booking-policy';
import { MAX_ONLINE_BOOKING_GUESTS } from '@common/constants/booking.constants';
import { isDeepStrictEqual } from 'node:util';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  TOUR_BULK_DELETE_LIMIT,
  TOUR_SORT_FIELDS,
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
} from '@common/constants/tour.constants';
import type {
  BulkDeleteToursRequest,
  CreateTourRequest,
  PublicTourDetail,
  PublicTourListQuery,
  PublicTourListResponse,
  PublicDepartureQuote,
  PublicDepartureQuoteRequest,
  PublicTourRequest,
  PublicTourReviewsQuery,
  PublicTourSearchQuery,
  TourGuestAgeRules,
  TourDetail,
  TourListQuery,
  TourLocaleRequest,
  TourPage,
  UpdateTourGuestAgeRulesRequest,
  WriteTourPageRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  normalizeTitle,
  normalizeTourPage,
  requireTourDuration,
} from '@booking/catalog/catalog.validation';
import {
  mapPublicTour,
  mapPublicTourCard,
} from '@booking/catalog/mappers/public-tour.mapper';
import {
  toTourSlug,
  mapTour,
  mapTourDetail,
} from '@booking/catalog/mappers/tour.mapper';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { maxUnsignedInteger } from '@booking/common/booking.constants';
import { requireTourLocale } from '@booking/common/booking.validation';
import {
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
} from '@booking/common/booking.validation';

function validateTourAges(
  guestAgeRules?: TourGuestAgeRules,
  agePolicyId?: string,
) {
  if (agePolicyId !== undefined) {
    requireBookingId(agePolicyId);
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
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly clock: BookingClock,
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

  updateGuestAgeRules(
    {
      id,
      guestAgeRules,
      useDefaultAgePolicy,
      agePolicyId,
      unlinkAgePolicy,
      actorUserId,
    }: UpdateTourGuestAgeRulesRequest,
    processId?: string,
  ) {
    if (
      (useDefaultAgePolicy &&
        (guestAgeRules || agePolicyId || unlinkAgePolicy)) ||
      (unlinkAgePolicy && (agePolicyId || !guestAgeRules)) ||
      (!useDefaultAgePolicy && !guestAgeRules && !agePolicyId)
    ) {
      throw new BadRequestException('Invalid age policy selection');
    }

    validateTourAges(guestAgeRules, agePolicyId);

    return this.catalog.updateGuestAgeRules(
      requireBookingId(id),
      { guestAgeRules, agePolicyId, useDefaultAgePolicy, unlinkAgePolicy },
      staffBookingAudit(actorUserId, new Date(), processId),
    );
  }

  async bulkDelete(
    { ids = [], actorUserId }: BulkDeleteToursRequest,
    processId?: string,
  ) {
    if (
      !ids.length ||
      ids.length > TOUR_BULK_DELETE_LIMIT ||
      !actorUserId?.trim() ||
      actorUserId.length > 128
    ) {
      throw new BadRequestException('Invalid tour deletion');
    }

    const uniqueIds = requireDistinctBookingIds(ids, 'Duplicate tour IDs');

    const deleted = await this.catalog.softDeleteMany(
      uniqueIds,
      actorUserId,
      processId,
    );

    return { deleted };
  }

  async create(
    {
      title: name,
      locationLabel: destination,
      destinationIds = [],
      agePolicyId,
      guestAgeRules,
      durationDays,
      actorUserId,
      idempotencyKey,
    }: CreateTourRequest,
    processId?: string,
  ): Promise<TourDetail> {
    if (!actorUserId?.trim()) {
      throw new BadRequestException('Missing create actor');
    }

    const title = normalizeTitle(name);
    const locationLabel = normalizeTitle(destination);
    const days = requireTourDuration(durationDays);

    if (!title || !locationLabel) {
      throw new BadRequestException('Provide a tour title and destination');
    }

    validateTourAges(guestAgeRules, agePolicyId);

    const baseSlug = toTourSlug(title) || 'hanh-trinh';
    const introduction = `Gợi ý hành trình ${days} ngày khám phá ${locationLabel}. Lịch trình và trải nghiệm sẽ được trao đổi theo nhu cầu của bạn.`;
    const draft: TourPage = {
      title,
      description: introduction,
      headline: [title],
      locationLabel,
      destinationIds: requireDistinctBookingIds(
        destinationIds,
        'Duplicate destination IDs',
      ),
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
      {
        title: name,
        locationLabel: destination,
        durationDays,
        ...(agePolicyId ? { agePolicyId } : {}),
        ...(guestAgeRules ? { guestAgeRules } : {}),
        ...(destinationIds.length ? { destinationIds } : {}),
      },
      async (manager) => {
        const tour = await this.catalog.create(baseSlug, draft, manager, {
          agePolicyId,
          guestAgeRules,
        });

        await recordBookingAudit(
          manager,
          staffBookingAudit(actorUserId, new Date(), processId),
          'tour.create',
          { id: tour.id, code: String(tour.publicId) },
          [
            { name: 'locale', after: 'vi' },
            { name: 'version', after: '1' },
          ],
        );

        return mapTourDetail(tour, 'vi');
      },
    );
  }

  async write(
    {
      id: value,
      locale: requestedLocale,
      version,
      page,
      actorUserId,
    }: WriteTourPageRequest,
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
      publish ||
        !isDeepStrictEqual(current.page, JSON.parse(JSON.stringify(values)))
        ? staffBookingAudit(actorUserId, new Date(), context.processId)
        : undefined,
    );

    return mapTourDetail(updated, locale);
  }

  async listPublic({
    locale,
    page,
    filters,
  }: PublicTourListQuery): Promise<PublicTourListResponse> {
    const { items, total } = await this.catalog.listPublic(
      requireTourLocale(locale),
      page,
      filters,
    );

    return { items: items.map(mapPublicTourCard), total };
  }

  searchOptions({ locale, q }: PublicTourSearchQuery) {
    return this.catalog.searchOptions(requireTourLocale(locale), q);
  }

  async publicReviews(query: PublicTourReviewsQuery) {
    const pageSize = 5;
    const result = await this.catalog.publicReviews(
      query,
      requireTourLocale(query.locale),
      pageSize + 1,
    );

    if (!result) {
      throw new NotFoundException('Tour not found');
    }

    const items = result.items.slice(0, pageSize);

    return {
      summary: result.summary,
      items,
      nextCursor: result.items.length > pageSize ? items.at(-1)?.id : undefined,
    };
  }

  async quotePublicDeparture({
    locale,
    slug,
    departureId,
    adultCount,
    childCount,
    infantCount,
  }: PublicDepartureQuoteRequest): Promise<PublicDepartureQuote> {
    const tour = await this.getPublic({ slug, locale });
    const trip = tour.departures.find(({ id }) => id === departureId);
    const quote: PublicDepartureQuote = {
      slug: tour.slug,
      title: tour.page?.title ?? tour.slug,
      publicPath: tour.publicPath ?? '',
      departureId,
      departureCode: trip?.code ?? '',
      departureDate: trip?.departureDate ?? '',
      adultCount,
      childCount,
      infantCount,
      remainingSeats: trip?.remainingSeats,
      priceVnd: trip?.priceVnd,
      childPriceVnd: trip?.childPriceVnd,
      infantPriceVnd: trip?.infantPriceVnd,
    };
    const today = bookingDate(this.clock.now());
    const count = adultCount + childCount + infantCount;

    if (!trip || trip.departureDate < today) {
      return { ...quote, issue: 'unavailableDeparture' };
    }
    if (!adultCount) {
      return { ...quote, issue: 'adultRequired' };
    }
    if (count > MAX_ONLINE_BOOKING_GUESTS) {
      return { ...quote, issue: 'largeGroup' };
    }
    if (trip.departureDate === today) {
      return { ...quote, issue: 'sameDay' };
    }
    if (trip.remainingSeats === undefined) {
      return { ...quote, issue: 'seatAvailabilityUnknown' };
    }
    if (count > trip.remainingSeats) {
      return {
        ...quote,
        issue: trip.remainingSeats === 0 ? 'soldOut' : 'notEnoughSeats',
      };
    }
    if (
      (childCount > 0 && trip.childPriceVnd === undefined) ||
      (infantCount > 0 && trip.infantPriceVnd === undefined)
    ) {
      return { ...quote, issue: 'priceOnRequest' };
    }

    return {
      ...quote,
      totalVnd: bookingTotal({ ...quote, adultPriceVnd: trip.priceVnd }),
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
          slug.length > TOUR_PAGE_LIMITS.slug ||
          !TOUR_SLUG_PATTERN.test(slug)
        : !Number.isInteger(publicId) || publicId < 1 || publicId > 0x7fffffff
    ) {
      throw new NotFoundException('Tour not found');
    }

    const locale = requireTourLocale(requestedLocale);
    const tour = await this.catalog.getPublic(publicId ?? slug, locale);

    if (!tour) {
      throw new NotFoundException('Tour not found');
    }

    return mapPublicTour(tour, locale);
  }
}
