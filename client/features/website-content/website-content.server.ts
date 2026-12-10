import "server-only";
import { cache } from "react";
import { websiteContentApi } from "./website-content.api";
import type { ContentKind, ContentLocale } from "./website-content.schema";

export const getPublicWebsiteContent = cache(
  (key: string, locale: ContentLocale, kind: ContentKind) =>
    websiteContentApi.publicDetail(key, locale, kind),
);

export const getPublicWebsiteLinks = cache((locale: ContentLocale) =>
  websiteContentApi.links(locale),
);
