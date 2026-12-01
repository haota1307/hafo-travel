import http, { type HttpOptions } from "@/lib/http";
import {
  SiteSettingsSchema,
  type SiteSettingsFormValues,
} from "./site-settings.schema";

export const siteSettingsPath = "/site-settings";

export const siteSettingsCacheTag = "site-settings";

export const siteSettingsApiRequest = {
  async get(options?: Pick<HttpOptions, "signal" | "cache" | "next">) {
    const { payload } = await http.get(siteSettingsPath, options);

    return SiteSettingsSchema.nullable().parse(payload);
  },

  async update(
    version: number,
    { logo, favicon, sharingImage, ...values }: SiteSettingsFormValues,
  ) {
    const { payload } = await http.put(siteSettingsPath, {
      version,
      values,
      logoMediaId: logo?.mediaId ?? "",
      faviconMediaId: favicon?.mediaId ?? "",
      sharingImageMediaId: sharingImage?.mediaId ?? "",
    });

    return SiteSettingsSchema.parse(payload);
  },
};
