import {
  TOUR_LOCALES,
  type TourLocale,
} from '@common/constants/tour.constants';
import type {
  PublicTourDetail,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';

import { publicTourPath } from '@booking/catalog/domain/tour-slug';
import {
  mapGuestAgeRules,
  mapDepartures,
} from '@booking/catalog/mappers/tour.mapper';
import type {
  PublicTourCardRow,
  PublicTourRow,
} from '@booking/catalog/repositories/catalog.repository';

export function publicTourPage(page: TourPage): TourPage {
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

export function mapPublicTourCard({
  slug,
  publicId,
  page,
  fromPriceVnd,
  departureDate,
  departureId,
  averageRating,
  reviewCount,
}: PublicTourCardRow) {
  return {
    slug,
    publicPath: publicTourPath(publicId, slug, page.title),
    title: page.cardTitle?.some(Boolean) ? page.cardTitle : [page.title],
    properties: page.cardProperties?.some(
      ({ label, detail }) => label || detail,
    )
      ? page.cardProperties
      : [{ label: page.locationLabel, detail: '' }],
    image: page.coverImage ?? page.images?.[0],
    locationLabel: page.locationLabel ?? undefined,
    durationDays: page.durationDays ?? undefined,
    durationNights: page.durationNights ?? undefined,
    departureDate: departureDate ?? undefined,
    departureId: departureId ?? undefined,
    averageRating: averageRating ?? undefined,
    reviewCount,
    fromPriceVnd: fromPriceVnd === null ? undefined : Number(fromPriceVnd),
  };
}

export function mapPublicTour(
  tour: PublicTourRow,
  locale: TourLocale,
): PublicTourDetail {
  const publishedLocales = TOUR_LOCALES.filter(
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

export function bookingItinerary(source: TourPage | null) {
  const page = source ? publicTourPage(source) : undefined;
  const days = page?.layout
    ? page.layout.blocks.flatMap(({ kind, days }) => {
        if (kind === 'full-program') {
          return page.itinerary ?? [];
        }

        return kind === 'itinerary' ? days : [];
      })
    : (page?.itinerary ?? []);

  return days
    .filter(({ title, description }) => title?.trim() || description?.trim())
    .map(({ title, description }) => ({
      title: title ?? '',
      description: description ?? '',
    }));
}
