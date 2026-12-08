import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { mediaImageMimeType } from "@/features/media/media-file";
import type { SiteSettings } from "@/features/site-settings/site-settings.schema";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";
import { routing, type Locale } from "@/i18n/routing";
import { publicSiteConfig } from "./site.config";

type PublicMetadataOptions = {
  locale: string;
  title?: string;
  description?: string;
  path?: string;
  localizedPaths?: Partial<Record<Locale, string>>;
};

export function createSiteIcons(
  favicon: SiteSettings["favicon"],
): Metadata["icons"] {
  const { brand } = publicSiteConfig;

  return {
    icon: favicon
      ? {
          url: favicon.url,
          type: mediaImageMimeType[favicon.format],
        }
      : [
          { url: brand.favicon, type: "image/svg+xml" },
          { url: "/public-site/brand/favicon.ico" },
        ],
    apple: brand.appleIcon,
  };
}

export async function createPublicMetadata({
  locale,
  title,
  description,
  path = "",
  localizedPaths,
}: PublicMetadataOptions): Promise<Metadata> {
  const origin = process.env.NEXT_PUBLIC_SITE_URL;
  const { values, favicon, sharingImage } = await getPublicSiteSettings();
  const { brand } = publicSiteConfig;
  const siteTitle =
    (locale === "en" ? values.titleEn : values.titleVi) || values.name;
  const configuredDescription =
    locale === "en" ? values.descriptionEn : values.descriptionVi;
  const pageTitle =
    title && title !== siteTitle ? `${title} | ${siteTitle}` : siteTitle;
  let pageDescription = description || configuredDescription;

  if (!pageDescription) {
    const t = await getTranslations({ locale, namespace: "publicSite" });
    pageDescription = t(publicSiteConfig.descriptionKey);
  }

  const image = sharingImage
    ? {
        url: sharingImage.url,
        width: sharingImage.width,
        height: sharingImage.height,
        alt: values.name,
      }
    : { url: brand.openGraph, alt: values.name };

  return {
    metadataBase: new URL(origin || "http://localhost:3000"),
    title: pageTitle,
    description: pageDescription,
    ...(origin
      ? {
          alternates: {
            canonical: `/${locale}${path}`,
            languages: Object.fromEntries(
              routing.locales.flatMap((value) => {
                const localizedPath = localizedPaths
                  ? localizedPaths[value]
                  : path;

                return localizedPath === undefined
                  ? []
                  : [[value, `/${value}${localizedPath}`]];
              }),
            ),
          },
        }
      : {}),
    openGraph: {
      title: pageTitle,
      description: pageDescription,
      siteName: values.name,
      locale: locale === "vi" ? "vi_VN" : "en_US",
      type: "website",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description: pageDescription,
      images: [image],
    },
    icons: createSiteIcons(favicon),
  };
}
