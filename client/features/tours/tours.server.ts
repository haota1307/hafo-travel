import "server-only";

import { cache } from "react";
import { toursApi } from "./tours.api";
import type { PublicTourSearch } from "./tours.schema";

export const getPublicTours = cache((locale: string) =>
  toursApi.publicList(locale),
);

export const getPublicTourPage = cache(
  (locale: string, search: PublicTourSearch) =>
    toursApi.publicPage(locale, search),
);

export const getPublicTour = cache(async (slug: string, locale: string) => {
  if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return null;
  }

  return toursApi.publicDetail(slug, locale);
});

export const getPublicTourByRoute = cache((segment: string, locale: string) => {
  if (segment.length > 131) {
    return null;
  }

  const match = /^([a-z0-9]+(?:-[a-z0-9]+)*)-([1-9]\d{0,9})$/.exec(segment);
  const publicId = Number(match?.[2]);

  if (!match || match[1].length > 120 || publicId > 0x7fffffff) {
    return null;
  }

  return toursApi.publicDetail(publicId, locale);
});

export function publicTourRedirectPath(
  locale: string,
  path: string,
  searchParams: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) {
      continue;
    }

    for (const item of Array.isArray(value) ? value : [value]) {
      query.append(key, item);
    }
  }

  return `/${locale}${path}${query.size ? `?${query}` : ""}`;
}

export async function getPublicTourLabels(locale: string) {
  const tours = await getPublicTours(locale).catch(() => []);

  return Object.fromEntries(
    tours.map(({ slug, title }) => [slug, title.join(" ")]),
  );
}
