import { publicTourPath } from '@booking/catalog/domain/tour-slug';
import { mapDeparture } from '@booking/departure/mappers/departure.mapper';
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
} from '@common/constants/tour.constants';
import type {
  BulkDeleteToursRequest,
  CreateTourRequest,
  GroupTourQuery,
  TourProfilesRequest,
  TourParty,
  PublicTourDeparture,
  TourPage,
  PublicTourDetail,
  PublicTourListQuery,
  PublicTourListResponse,
  PublicDepartureQuote,
  PublicDepartureQuoteRequest,
  PublicTourRequest,
  PublicTourReviewsQuery,
  PublicTourSearchQuery,
  TourDetail,
  TourListQuery,
  TourLocaleRequest,
  UpdateTourGuestAgeRulesRequest,
  WriteTourPageRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import {
  normalizeTitle,
  normalizeTourPage,
  requirePublicTourIdentifier,
  requireTourDuration,
  validateTourAges,
} from '@booking/catalog/catalog.validation';
import {
  canPublishTourPage,
  initialTourDraft,
} from '@booking/catalog/domain/tour-page';
import {
  bookingItinerary,
  publicTourPage,
  mapPublicTour,
  mapPublicTourCard,
} from '@booking/catalog/mappers/public-tour.mapper';
import { mapTour, mapTourDetail } from '@booking/catalog/mappers/tour.mapper';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import { maxUnsignedInteger } from '@booking/common/booking.constants';
import {
  requireBookingId,
  requireDistinctBookingIds,
  requireListRange,
  requireListSort,
  requireTourLocale,
} from '@booking/common/booking.validation';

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
      durationNights,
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
    const days = requireTourDuration(durationDays, durationNights);

    if (!title || !locationLabel) {
      throw new BadRequestException('Provide a tour title and destination');
    }

    validateTourAges(guestAgeRules, agePolicyId);

    const draft = initialTourDraft(
      title,
      locationLabel,
      days,
      requireDistinctBookingIds(destinationIds, 'Duplicate destination IDs'),
      durationNights,
    );

    return this.catalog.withCreateKey(
      { operation: 'tour.create', actorId: actorUserId, key: idempotencyKey },
      {
        title: name,
        locationLabel: destination,
        durationDays,
        ...(durationNights !== undefined ? { durationNights } : {}),
        ...(agePolicyId ? { agePolicyId } : {}),
        ...(guestAgeRules ? { guestAgeRules } : {}),
        ...(destinationIds.length ? { destinationIds } : {}),
      },
      async (manager) => {
        const tour = await this.catalog.create(draft, manager, {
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

    if (publish && !canPublishTourPage(normalized)) {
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

  async getTourProfiles({ locale, choices, party }: TourProfilesRequest) {
    if (!choices.length || choices.length > 12) {
      throw new BadRequestException('Invalid number of tours');
    }

    for (const { slug, departureId } of choices) {
      requirePublicTourIdentifier(slug);

      if (departureId !== undefined) {
        requireBookingId(departureId);
      }
    }

    const rows = await this.catalog.tourProfiles(
      requireTourLocale(locale),
      choices,
    );
    const items = rows.map(
      ({ slug, publicId, page, averageRating, reviewCount, departure }) => {
        const visible: Partial<TourPage> = publicTourPage(page);
        const trip = departure ? mapDeparture(departure) : undefined;
        const pricing =
          party && trip ? this.departurePricing(trip, party) : undefined;
        const highlights = [
          ...bookingItinerary(page).map((day) =>
            [day.title, day.description].filter(Boolean).join(' · '),
          ),
          ...(visible.special ?? []),
          ...(visible.schedule ?? []).map((item) => item.description),
          ...(visible.about ?? []),
          visible.description ?? '',
        ]
          .filter(Boolean)
          .slice(0, 24)
          .map((text) => text.slice(0, 400));

        return {
          slug,
          title: page.title || slug,
          path: publicTourPath(publicId, slug, page.title),
          durationDays: page.durationDays ?? undefined,
          highlights,
          reviewCount,
          averageRating: averageRating ?? undefined,
          departure: trip,
          totalVnd: pricing?.totalVnd,
          issue: pricing?.issue,
        };
      },
    );

    return { items };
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

  async compareGroupTours(query: GroupTourQuery) {
    const { adultCount, childCount, infantCount, maxTotal } = query;
    const locale = requireTourLocale(query.locale);

    if (
      !adultCount ||
      adultCount + childCount + infantCount > MAX_ONLINE_BOOKING_GUESTS ||
      !Number.isSafeInteger(maxTotal) ||
      maxTotal < 0
    ) {
      throw new BadRequestException('Invalid group or budget');
    }

    const quotes = await this.catalog.compareGroupTours(
      { ...query, locale },
      bookingDate(this.clock.now()),
    );

    return { quotes };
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

    return { ...quote, ...this.departurePricing(trip, quote) };
  }

  private departurePricing(
    trip: PublicTourDeparture | undefined,
    party: TourParty,
  ): Pick<PublicDepartureQuote, 'issue' | 'totalVnd'> {
    const today = bookingDate(this.clock.now());
    const { adultCount, childCount, infantCount } = party;
    const count = adultCount + childCount + infantCount;

    if (!trip || trip.departureDate < today) {
      return { issue: 'unavailableDeparture' };
    }
    if (!adultCount) {
      return { issue: 'adultRequired' };
    }
    if (count > MAX_ONLINE_BOOKING_GUESTS) {
      return { issue: 'largeGroup' };
    }
    if (trip.departureDate === today) {
      return { issue: 'sameDay' };
    }
    if (trip.remainingSeats === undefined) {
      return { issue: 'seatAvailabilityUnknown' };
    }
    if (count > trip.remainingSeats) {
      return {
        issue: trip.remainingSeats === 0 ? 'soldOut' : 'notEnoughSeats',
      };
    }
    if (
      (childCount > 0 && trip.childPriceVnd === undefined) ||
      (infantCount > 0 && trip.infantPriceVnd === undefined)
    ) {
      return { issue: 'priceOnRequest' };
    }

    return {
      totalVnd: bookingTotal({
        ...party,
        adultPriceVnd: trip.priceVnd,
        childPriceVnd: trip.childPriceVnd,
        infantPriceVnd: trip.infantPriceVnd,
      }),
    };
  }

  async getPublic({
    slug,
    publicId,
    locale: requestedLocale,
  }: PublicTourRequest): Promise<PublicTourDetail> {
    const identifier = requirePublicTourIdentifier(slug, publicId);
    const locale = requireTourLocale(requestedLocale);
    const tour = await this.catalog.getPublic(identifier, locale);

    if (!tour) {
      throw new NotFoundException('Tour not found');
    }

    return mapPublicTour(tour, locale);
  }
}
