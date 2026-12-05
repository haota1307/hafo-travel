import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PublishedTourLocales } from "@/features/public-site/components/language-switcher";
import { RetreatPage } from "@/features/public-site/pages/retreat-page";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { getPublicTour, getPublicTours } from "@/features/tours/tours.server";

type PageProps = { params: Promise<{ locale: string; retreatSlug: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { locale, retreatSlug } = await params;
  const tour = await getPublicTour(retreatSlug, locale);

  if (!tour) {
    notFound();
  }

  return createPublicMetadata({
    locale,
    title: tour.page.title,
    description: tour.page.description,
    path: `/${tour.slug}`,
    availableLocales: tour.publishedLocales,
  });
}

export default async function Page({ params }: PageProps) {
  const { locale, retreatSlug } = await params;
  setRequestLocale(locale);

  const tour = await getPublicTour(retreatSlug, locale);

  if (!tour) {
    notFound();
  }

  const cards = tour.page.relatedSlugs.length
    ? await getPublicTours(locale)
    : [];
  const bySlug = new Map(cards.map((card) => [card.slug, card]));
  const related = tour.page.relatedSlugs.flatMap(
    (slug) => bySlug.get(slug) ?? [],
  );

  return (
    <>
      <PublishedTourLocales locales={tour.publishedLocales} />
      <RetreatPage tour={tour} related={related} />
    </>
  );
}
