import {
  TOUR_LOCALES,
  type TourLocale,
  TOUR_PAGE_LIMITS,
} from '@common/constants/tour.constants';
import type {
  TourDetail,
  TourSummary,
  TourGuestAgeRules,
} from '@common/interfaces/grpc/booking/v1/booking';

import type {
  TourSummaryRow,
  TourDetailRow,
  TourDepartureRow,
} from '@booking/catalog/repositories/catalog.repository';
import { mapDeparture } from '@booking/departure/mappers/departure.mapper';

export function toTourSlug(title: string) {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function publicTourPath(
  publicId: number,
  slug: string,
  title: string | null,
) {
  const localizedSlug = toTourSlug(title ?? '')
    .slice(0, TOUR_PAGE_LIMITS.slug)
    .replace(/-+$/, '');

  return `/retreats/${localizedSlug || slug}-${publicId}`;
}

export function mapTour(row: TourSummaryRow): TourSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    locationLabel: row.locationLabel,
    durationDays: row.durationDays ?? undefined,
    locales: TOUR_LOCALES.map((locale) => ({
      locale,
      version: Number(row[`${locale}Version`] ?? 0),
      publishedAt: row[`${locale}PublishedAt`]?.toISOString(),
      hasUnpublishedChanges: row[`${locale}HasChanges`],
    })),
  };
}

export function mapDepartures(rows: TourDepartureRow[]) {
  const departures = rows.map(mapDeparture);
  const fromPriceVnd = departures.reduce<number | undefined>(
    (minimum, { priceVnd }) =>
      minimum === undefined ? priceVnd : Math.min(minimum, priceVnd),
    undefined,
  );

  return { departures, fromPriceVnd };
}

export function mapGuestAgeRules({
  childMinAge,
  adultMinAge,
}: Pick<TourDetailRow, 'childMinAge' | 'adultMinAge'>):
  TourGuestAgeRules | undefined {
  if (childMinAge === null || adultMinAge === null) {
    return undefined;
  }

  return { childMinAge, adultMinAge };
}

export function mapTourDetail(
  row: TourDetailRow,
  locale: TourLocale,
): TourDetail {
  return {
    tour: mapTour(row),
    locale,
    version: Number(row[`${locale}Version`] ?? 0),
    page: row.draftPage ?? undefined,
    publicPath: row[`${locale}PublishedAt`]
      ? publicTourPath(row.publicId, row.slug, row.publishedTitle)
      : undefined,
    agePolicySource: row.agePolicySource ?? undefined,
    currentAgePolicy: row.currentAgePolicy ?? undefined,
    guestAgeRules: mapGuestAgeRules(row),
    ...mapDepartures(row.departures),
  };
}
