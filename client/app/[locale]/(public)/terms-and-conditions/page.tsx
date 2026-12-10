import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import type { ContentLocale } from "@/features/website-content/website-content.schema";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { TermsAndConditionsPage } from "@/features/public-site/pages/terms-and-conditions-page";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });
  const content = await getPublicWebsiteContent(
    "terms",
    locale as ContentLocale,
    "builtin",
  );

  return createPublicMetadata({
    locale,
    title: content?.page.title || t("terms.title"),
    description: content?.page.description || t("metadata.termsDescription"),
    path: "/terms-and-conditions",
    localizedPaths: content?.localizedPaths,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: ContentLocale }>;
}) {
  const { locale } = await params;
  const content = await getPublicWebsiteContent("terms", locale, "builtin");

  if (!content) {
    return <TermsAndConditionsPage />;
  }

  const links = await getPublicWebsiteLinks(locale);

  return <PublicWebsiteContent content={content} links={links} />;
}
