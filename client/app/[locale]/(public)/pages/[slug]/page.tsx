import { notFound, permanentRedirect } from "next/navigation";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import type { ContentLocale } from "@/features/website-content/website-content.schema";

type Props = { params: Promise<{ locale: ContentLocale; slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  const content = await getPublicWebsiteContent(slug, locale, "page");

  if (!content) {
    notFound();
  }

  return createPublicMetadata({
    locale,
    title: content.page.title,
    description: content.page.description,
    path: content.path,
    localizedPaths: content.localizedPaths,
  });
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  const content = await getPublicWebsiteContent(slug, locale, "page");

  if (!content) {
    notFound();
  }

  if (content.redirect) {
    permanentRedirect(`/${locale}${content.path}`);
  }

  const links = await getPublicWebsiteLinks(locale);

  return <PublicWebsiteContent content={content} links={links} />;
}
