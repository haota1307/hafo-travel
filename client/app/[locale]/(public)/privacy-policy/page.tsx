import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import type { ContentLocale } from "@/features/website-content/website-content.schema";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { PrivacyPolicyPage } from "@/features/public-site/pages/privacy-policy-page";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "publicSite" });
  const content = await getPublicWebsiteContent(
    "privacy",
    locale as ContentLocale,
    "builtin",
  );

  return createPublicMetadata({
    locale,
    title: content?.page.title || t("privacy.title"),
    description: content?.page.description || t("metadata.privacyDescription"),
    path: "/privacy-policy",
    localizedPaths: content?.localizedPaths,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: ContentLocale }>;
}) {
  const { locale } = await params;
  const content = await getPublicWebsiteContent("privacy", locale, "builtin");

  if (!content) {
    return <PrivacyPolicyPage />;
  }

  const links = await getPublicWebsiteLinks(locale);

  return <PublicWebsiteContent content={content} links={links} />;
}
