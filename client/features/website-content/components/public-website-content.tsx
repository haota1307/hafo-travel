import { PublishedTourLocales } from "@/features/public-site/components/language-switcher";
import type { ContactFormProps } from "@/features/public-site/components/contact-form";
import type { Experience } from "@/features/public-site/data/experiences";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";
import type { PublicTourCard } from "@/features/tours/tours.schema";
import type { PublicContent } from "../website-content.schema";
import { WebsiteContentView } from "./website-content-view";
export { experienceItems } from "./website-content-view";

export async function PublicWebsiteContent({
  content,
  links,
  tours,
  experiences,
  contact,
}: {
  content: PublicContent;
  links: Record<string, string>;
  tours?: PublicTourCard[];
  experiences?: Experience[];
  contact?: ContactFormProps;
}) {
  const settings =
    content.key === "terms" || content.key === "privacy"
      ? await getPublicSiteSettings()
      : null;

  return (
    <>
      <PublishedTourLocales paths={content.localizedPaths} />
      <WebsiteContentView
        content={content}
        links={links}
        tours={tours}
        experiences={experiences}
        contact={contact}
        settings={settings?.values}
      />
    </>
  );
}
