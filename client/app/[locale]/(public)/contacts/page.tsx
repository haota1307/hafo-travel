import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import type { ContentLocale } from "@/features/website-content/website-content.schema";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { ContactsPage } from "@/features/public-site/pages/contacts-page";
import { getLocale, getTranslations } from "next-intl/server";
import { getPublicTour } from "@/features/tours/tours.server";
import {
  DepartureChoiceSchema,
  guestCountFields,
  readGuestCount,
} from "@/features/departures/departure-selection";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });
  const content = await getPublicWebsiteContent(
    "contact",
    locale as ContentLocale,
    "builtin",
  );

  return createPublicMetadata({
    locale,
    title: content?.page.title || t("contacts"),
    description: content?.page.description || t("metadata.contactsDescription"),
    path: "/contacts",
    localizedPaths: content?.localizedPaths,
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { retreat, departureId, departureDate, ...query } = await searchParams;
  const tour =
    typeof retreat === "string" && retreat
      ? await getPublicTour(retreat, await getLocale())
      : null;
  const hasSelection =
    departureId !== undefined ||
    departureDate !== undefined ||
    guestCountFields.some((key) => query[key] !== undefined);
  const counts = {
    adultCount: readGuestCount(query.adultCount),
    childCount: readGuestCount(query.childCount),
    infantCount: readGuestCount(query.infantCount),
  };
  const selection = DepartureChoiceSchema.pick({
    departureId: true,
    departureDate: true,
  }).safeParse({
    departureId,
    departureDate,
  });
  const selectedTrip = selection.success
    ? tour?.departures.find(
        (trip) =>
          trip.id === selection.data.departureId &&
          trip.departureDate === selection.data.departureDate,
      )
    : undefined;

  const locale = (await getLocale()) as ContentLocale;
  const content = await getPublicWebsiteContent("contact", locale, "builtin");
  const contact = {
    retreat: tour
      ? {
          slug: tour.slug,
          title: tour.page.title,
          departures: tour.departures,
          guestAgeRules: tour.guestAgeRules,
        }
      : undefined,
    selectedDeparture: hasSelection
      ? {
          id: selectedTrip?.id,
          counts: {
            adultCount: counts.adultCount ?? 1,
            childCount: counts.childCount ?? 0,
            infantCount: counts.infantCount ?? 0,
          },
        }
      : undefined,
  };

  if (content) {
    const links = await getPublicWebsiteLinks(locale);

    return (
      <PublicWebsiteContent content={content} links={links} contact={contact} />
    );
  }

  return <ContactsPage {...contact} />;
}
