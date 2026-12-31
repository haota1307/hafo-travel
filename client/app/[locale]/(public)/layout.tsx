import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SelectionProvider } from "@/features/assistant/selection";
import { AssistantChat } from "@/features/assistant/components/assistant-chat";
import { PublicExperience } from "@/features/public-site/components/public-experience";
import { SiteHeader } from "@/features/public-site/components/site-header";
import { SiteFooter } from "@/features/public-site/components/site-footer";
import { CookieNotice } from "@/features/public-site/components/cookie-notice";
import { createPublicMetadata } from "@/features/public-site/metadata";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";
import "@/features/public-site/styles/public-site.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return createPublicMetadata({ locale });
}

export default async function PublicLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const [t, settings] = await Promise.all([
    getTranslations("publicSite"),
    getPublicSiteSettings(),
  ]);

  return (
    <PublicExperience>
      <SelectionProvider>
        <a href="#public-main" className="skip-link">
          {t("skipToContent")}
        </a>
        <SiteHeader name={settings.values.name} logo={settings.logo} />
        <div className="page-wrapper flex min-h-[inherit] flex-col">
          <main id="public-main" className="main-wrapper grow" tabIndex={-1}>
            {children}
          </main>
          <SiteFooter settings={settings} />
        </div>
        <CookieNotice />
        <AssistantChat />
      </SelectionProvider>
    </PublicExperience>
  );
}
