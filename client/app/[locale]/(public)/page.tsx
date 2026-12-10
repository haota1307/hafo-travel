import { createPublicMetadata } from "@/features/public-site/metadata";
import { getLocale } from "next-intl/server";
import { HomePage } from "@/features/public-site/pages/home-page";
import { getPublicTours } from "@/features/tours/tours.server";
import {
  getPublicWebsiteContent,
  getPublicWebsiteLinks,
} from "@/features/website-content/website-content.server";
import { PublicWebsiteContent } from "@/features/website-content/components/public-website-content";
import {
  experienceItems,
  type ContentLocale,
} from "@/features/website-content/website-content.schema";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: ContentLocale }>;
}) {
  const { locale } = await params;
  const content = await getPublicWebsiteContent("home", locale, "builtin");

  return createPublicMetadata({
    locale,
    description: content?.page.description,
    path: content?.path,
    localizedPaths: content?.localizedPaths,
  });
}

export default async function Page() {
  const locale = (await getLocale()) as ContentLocale;
  const [tours, content, experiences] = await Promise.all([
    getPublicTours(locale),
    getPublicWebsiteContent("home", locale, "builtin"),
    getPublicWebsiteContent("experiences", locale, "builtin"),
  ]);

  if (!content) {
    return <HomePage tours={tours} />;
  }

  const links = await getPublicWebsiteLinks(locale);
  const cards = experiences?.page.blocks.find(
    (block) => block.type === "experience-cards" && !block.hidden,
  );

  return (
    <PublicWebsiteContent
      content={content}
      links={links}
      tours={tours}
      experiences={experiences ? (experienceItems(cards) ?? []) : undefined}
    />
  );
}
