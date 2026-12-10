import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import type { ContentLocale } from "@/features/website-content/website-content.schema";
import { getTranslations } from "next-intl/server";
import { ExperiencesPage } from "@/features/public-site/pages/experiences-page";
import { createPublicMetadata } from "@/features/public-site/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });
  const content = await getPublicWebsiteContent(
    "experiences",
    locale as ContentLocale,
    "builtin",
  );

  return createPublicMetadata({
    locale,
    title: content?.page.title || t("experiences"),
    description:
      content?.page.description || t("metadata.experiencesDescription"),
    path: "/experiences",
    localizedPaths: content?.localizedPaths,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: ContentLocale }>;
}) {
  const { locale } = await params;
  const content = await getPublicWebsiteContent(
    "experiences",
    locale,
    "builtin",
  );

  if (!content) {
    return <ExperiencesPage />;
  }

  const links = await getPublicWebsiteLinks(locale);

  return <PublicWebsiteContent content={content} links={links} />;
}
