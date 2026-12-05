import { createPublicMetadata } from "@/features/public-site/metadata";
import { ContactsPage } from "@/features/public-site/pages/contacts-page";
import { getLocale, getTranslations } from "next-intl/server";
import { getPublicTour } from "@/features/tours/tours.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });

  return createPublicMetadata({
    locale,
    title: t("contacts"),
    description: t("metadata.contactsDescription"),
    path: "/contacts",
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ retreat?: string | string[] }>;
}) {
  const { retreat } = await searchParams;
  const tour =
    typeof retreat === "string" && retreat
      ? await getPublicTour(retreat, await getLocale())
      : null;

  return (
    <ContactsPage
      retreat={tour ? { slug: tour.slug, title: tour.page.title } : undefined}
    />
  );
}
