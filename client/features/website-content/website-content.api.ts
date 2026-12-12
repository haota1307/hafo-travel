import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import http, { HttpError } from "@/lib/http";
import {
  ContentDataSchema,
  ContentDetailSchema,
  ContentLinksSchema,
  ContentListSchema,
  ContentOwnersSchema,
  PublicContentSchema,
  type ContentData,
  type ContentKind,
  type ContentListParams,
  type ContentLocale,
} from "@/features/website-content/website-content.schema";

const contentPath = "/website-content";

const publicPath = "/public/website-content";

function pagePath(id: string) {
  return `${contentPath}/${encodeURIComponent(id)}`;
}

export const websiteContentApi = {
  async list(params: ContentListParams, signal?: AbortSignal) {
    const query = new URLSearchParams();

    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === "") {
        continue;
      }

      for (const part of Array.isArray(value) ? value : [value]) {
        query.append(key, String(part));
      }
    }

    const { payload } = await http.getAuthenticated(`${contentPath}?${query}`, {
      signal,
    });

    return ContentListSchema.parse(payload);
  },
  async owners(signal?: AbortSignal) {
    const { payload } = await http.getAuthenticated(`${contentPath}/owners`, {
      signal,
    });

    return ContentOwnersSchema.parse(payload);
  },
  async detail(id: string, locale: ContentLocale, signal?: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${pagePath(id)}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return ContentDetailSchema.parse(payload);
  },
  async create(title: string, actorId: string) {
    return idempotentPost(contentPath, { title }, ContentDetailSchema.parse, {
      actorId,
    });
  },
  resetCreate(actorId: string) {
    resetCreateKey(contentPath, actorId);
  },
  async write(
    id: string,
    locale: ContentLocale,
    version: number,
    page: ContentData,
    publish: boolean,
  ) {
    const input = { version, page: ContentDataSchema.parse(page) };
    const { payload } = publish
      ? await http.post(`${pagePath(id)}/publish/${locale}`, input)
      : await http.patch(`${pagePath(id)}/drafts/${locale}`, input);

    return ContentDetailSchema.parse(payload);
  },
  async unpublish(id: string, locale: ContentLocale) {
    await http.post(`${pagePath(id)}/unpublish/${locale}`, {});
  },
  async setDeleted(id: string, deleted: boolean) {
    await http.patch(`${pagePath(id)}/archive`, { archived: deleted });
  },
  async setOwner(id: string, ownerId: string | null) {
    await http.patch(`${pagePath(id)}/owner`, { ownerId });
  },
  async publicDetail(
    key: string,
    locale: ContentLocale,
    kind: ContentKind,
    signal?: AbortSignal,
  ) {
    const query = new URLSearchParams({ locale, kind });

    try {
      const { payload } = await http.get(
        `${publicPath}/pages/${encodeURIComponent(key)}?${query}`,
        { cache: "no-store", signal },
      );

      return PublicContentSchema.parse(payload);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) {
        return null;
      }

      throw error;
    }
  },
  async links(locale: ContentLocale, signal?: AbortSignal) {
    const { payload } = await http.get(
      `${publicPath}/links?${new URLSearchParams({ locale })}`,
      { cache: "no-store", signal },
    );

    return ContentLinksSchema.parse(payload);
  },
};
