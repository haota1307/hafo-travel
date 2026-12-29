import { getTranslations, setRequestLocale } from "next-intl/server";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { TourListPage } from "@/features/public-site/pages/tour-list-page";
import { PublicTourSearchSchema } from "@/features/tours/tours.schema";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });

  return createPublicMetadata({
    locale,
    title: t("exploreRetreats"),
    path: "/retreats",
  });
}

export default async function Page({ params, searchParams }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const search = PublicTourSearchSchema.parse(await searchParams);

  return <TourListPage locale={locale} search={search} />;
}
