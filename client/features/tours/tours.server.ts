import "server-only";

import { cache } from "react";
import { toursApi } from "./tours.api";

export const getPublicTours = cache((locale: string) =>
  toursApi.publicList(locale),
);

export const getPublicTour = cache(async (slug: string, locale: string) => {
  if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return null;
  }

  return toursApi.publicDetail(slug, locale);
});

export async function getPublicTourLabels(locale: string) {
  const tours = await getPublicTours(locale).catch(() => []);

  return Object.fromEntries(
    tours.map(({ slug, title }) => [slug, title.join(" ")]),
  );
}
