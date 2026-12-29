import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import {
  readBookingSelection,
  todayInVietnam,
} from "@/features/customer-bookings/booking-selection";
import { PublishedTourLocales } from "@/features/public-site/components/language-switcher";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { RetreatPage } from "@/features/public-site/pages/retreat-page";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";
import {
  getPublicTourByRoute,
  getPublicTours,
  publicTourRedirectPath,
} from "@/features/tours/tours.server";

type PageProps = {
  params: Promise<{ locale: string; retreat: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps) {
  const { locale, retreat } = await params;
  const tour = await getPublicTourByRoute(retreat, locale);

  if (!tour) {
    notFound();
  }

  return createPublicMetadata({
    locale,
    title: tour.page.title,
    description: tour.page.description,
    path: tour.publicPath,
    localizedPaths: tour.publicPaths,
  });
}

export default async function Page({ params, searchParams }: PageProps) {
  const { locale, retreat } = await params;
  setRequestLocale(locale);
  const tour = await getPublicTourByRoute(retreat, locale);

  if (!tour) {
    notFound();
  }

  if (tour.publicPath !== `/retreats/${retreat}`) {
    redirect(
      publicTourRedirectPath(locale, tour.publicPath, await searchParams),
    );
  }

  const [cards, settings] = await Promise.all([
    tour.page.relatedSlugs.length ? getPublicTours(locale) : [],
    getPublicSiteSettings(),
  ]);
  const bySlug = new Map(cards.map((card) => [card.slug, card]));
  const related = tour.page.relatedSlugs.flatMap(
    (slug) => bySlug.get(slug) ?? [],
  );
  const selection = readBookingSelection(await searchParams);

  return (
    <>
      <PublishedTourLocales paths={tour.publicPaths} />
      <RetreatPage
        tour={tour}
        organizer={settings.values.name}
        related={related}
        booking={{
          path: `${tour.publicPath}/book`,
          today: todayInVietnam(),
          selection,
        }}
      />
    </>
  );
}
