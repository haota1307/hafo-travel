import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import http, { HttpError } from "@/lib/http";
import { AgePolicyListSchema } from "@/features/catalogs/age-policies.schema";
import { DestinationSchema } from "@/features/catalogs/destinations.schema";
import { tourSearchParams } from "./tour-search";
import {
  BulkDeleteToursResultSchema,
  BulkDeleteToursSchema,
  GuestAgeRulesResponseSchema,
  PublicTourDetailSchema,
  PublicTourReviewsSchema,
  type PublicReviewFilters,
  PublicTourListSchema,
  PublicTourPageSchema,
  PublicTourSearchOptionsSchema,
  type PublicTourSearch,
  TourDetailSchema,
  TourListSchema,
  UpdateGuestAgeRulesSchema,
  toTourPageInput,
  type CreateTourInput,
  type UpdateGuestAgeRules,
  type TourListParams,
  type TourLocale,
  type TourPage,
} from "./tours.schema";

const toursPath = "/tours";

const destinationOptions = DestinationSchema.pick({
  id: true,
  nameVi: true,
  nameEn: true,
  active: true,
}).array();

function tourPath(id: string) {
  return `/tours/${encodeURIComponent(id)}`;
}

export const toursApi = {
  async agePolicies(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated("/tours/age-policies", {
      signal,
    });

    return AgePolicyListSchema.parse(payload).items;
  },

  async destinations(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated<{ items: unknown }>(
      "/tours/destinations",
      { signal },
    );

    return destinationOptions.parse(payload.items);
  },
  async list(
    { locale, page, limit, search, status, sort }: TourListParams,
    signal: AbortSignal,
  ) {
    const query = new URLSearchParams({
      locale,
      page: String(page),
      limit: String(limit),
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
      ...sort,
    });
    const { payload } = await http.getAuthenticated(`/tours?${query}`, {
      signal,
    });

    return TourListSchema.parse(payload);
  },
  async detail(id: string, locale: TourLocale, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${tourPath(id)}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return TourDetailSchema.parse(payload);
  },
  async create(input: CreateTourInput, actorId: string) {
    return idempotentPost(toursPath, input, TourDetailSchema.parse, {
      actorId,
    });
  },
  resetCreate(actorId: string) {
    resetCreateKey(toursPath, actorId);
  },
  async deleteMany(ids: string[]) {
    const { payload } = await http.post(
      "/tours/bulk-delete",
      BulkDeleteToursSchema.parse({ ids }),
    );

    return BulkDeleteToursResultSchema.parse(payload);
  },
  async updateGuestAgeRules(id: string, input: UpdateGuestAgeRules) {
    const { payload } = await http.patch(
      `${tourPath(id)}/guest-age-rules`,
      UpdateGuestAgeRulesSchema.parse(input),
    );

    return GuestAgeRulesResponseSchema.parse(payload);
  },
  async write(
    id: string,
    locale: TourLocale,
    version: number,
    page: TourPage,
    publish: boolean,
  ) {
    const input = { version, page: toTourPageInput(page) };
    const { payload } = publish
      ? await http.post(`${tourPath(id)}/publish/${locale}`, input)
      : await http.patch(`${tourPath(id)}/drafts/${locale}`, input);

    return TourDetailSchema.parse(payload);
  },
  async publicReviews(
    slug: string,
    locale: string,
    { rating, sort, hasImages }: PublicReviewFilters,
    after: string | undefined,
    signal: AbortSignal,
  ) {
    const query = new URLSearchParams({
      locale,
      sort,
      ...(rating ? { rating: String(rating) } : {}),
      ...(hasImages ? { hasImages: "true" } : {}),
      ...(after ? { after } : {}),
    });
    const { payload } = await http.get(
      `/public/tours/${encodeURIComponent(slug)}/reviews?${query}`,
      { cache: "no-store", signal },
    );

    return PublicTourReviewsSchema.parse(payload);
  },
  async publicList(locale: string, signal?: AbortSignal) {
    const { payload } = await http.get(
      `/public/tours?${new URLSearchParams({ locale })}`,
      { cache: "no-store", signal },
    );

    return PublicTourListSchema.parse(payload).items;
  },
  async publicSearchOptions(locale: string, q: string, signal?: AbortSignal) {
    const query = new URLSearchParams({ locale, q });
    const { payload } = await http.get(
      `/public/tours/search/options?${query}`,
      { cache: "no-store", signal },
    );

    return PublicTourSearchOptionsSchema.parse(payload);
  },
  async publicPage(
    locale: string,
    search: PublicTourSearch,
    signal?: AbortSignal,
  ) {
    const query = tourSearchParams(search);
    query.set("locale", locale);
    query.set("page", String(search.page));
    const { payload } = await http.get(`/public/tours?${query}`, {
      cache: "no-store",
      signal,
    });

    return PublicTourPageSchema.parse(payload);
  },
  async publicDetail(
    identifier: string | number,
    locale: string,
    signal?: AbortSignal,
  ) {
    const path =
      typeof identifier === "number"
        ? `by-id/${identifier}`
        : encodeURIComponent(identifier);

    try {
      const { payload } = await http.get(
        `/public/tours/${path}?${new URLSearchParams({ locale })}`,
        { cache: "no-store", signal },
      );

      return PublicTourDetailSchema.parse(payload);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) {
        return null;
      }

      throw error;
    }
  },
};
