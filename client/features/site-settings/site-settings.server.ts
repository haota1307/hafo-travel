import "server-only";

import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { cache } from "react";
import { publicSiteConfig } from "@/features/public-site/site.config";
import {
  siteSettingsApiRequest,
  siteSettingsCacheTag,
} from "./site-settings.api";
import type { SiteSettings, SiteSettingsValues } from "./site-settings.schema";

export const getDefaultSiteSettings = cache(
  async (): Promise<SiteSettingsValues> => {
    const [vi, en] = await Promise.all([
      getTranslations({ locale: "vi", namespace: "publicSite" }),
      getTranslations({ locale: "en", namespace: "publicSite" }),
    ]);

    return {
      name: publicSiteConfig.name,
      taglineVi: vi("footer.tagline"),
      taglineEn: en("footer.tagline"),
      phone: publicSiteConfig.phone,
      email: publicSiteConfig.email,
      address: "",
      mapUrl: "",
      zaloUrl: "",
      facebookUrl: "",
      titleVi: publicSiteConfig.title,
      titleEn: publicSiteConfig.title,
      descriptionVi: vi(publicSiteConfig.descriptionKey),
      descriptionEn: en(publicSiteConfig.descriptionKey),
    };
  },
);

export const getPublicSiteSettings = cache(async (): Promise<SiteSettings> => {
  await connection();

  const settings = await siteSettingsApiRequest
    .get({
      signal: AbortSignal.timeout(3000),
      cache: "force-cache",
      next: { tags: [siteSettingsCacheTag], revalidate: 60 },
    })
    .catch(() => null);

  return (
    settings ?? {
      version: 0,
      values: await getDefaultSiteSettings(),
      logo: null,
      favicon: null,
      sharingImage: null,
    }
  );
});
