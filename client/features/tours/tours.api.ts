import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import http, { HttpError } from "@/lib/http";
import {
  BulkDeleteToursResultSchema,
  BulkDeleteToursSchema,
  GuestAgeRulesResponseSchema,
  PublicTourDetailSchema,
  PublicTourListSchema,
  TourDetailSchema,
  TourListSchema,
  UpdateGuestAgeRulesSchema,
  toTourPageInput,
  type CreateTourInput,
  type GuestAgeRules,
  type TourListParams,
  type TourLocale,
  type TourPage,
} from "./tours.schema";

const toursPath = "/tours";

function tourPath(id: string) {
  return `/tours/${encodeURIComponent(id)}`;
}

export const toursApi = {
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
  async updateGuestAgeRules(id: string, guestAgeRules: GuestAgeRules | null) {
    const { payload } = await http.patch(
      `${tourPath(id)}/guest-age-rules`,
      UpdateGuestAgeRulesSchema.parse({ guestAgeRules }),
    );

    return GuestAgeRulesResponseSchema.parse(payload ?? {}).guestAgeRules;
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
  async publicList(locale: string, signal?: AbortSignal) {
    const { payload } = await http.get(
      `/public/tours?${new URLSearchParams({ locale })}`,
      { cache: "no-store", signal },
    );

    return PublicTourListSchema.parse(payload).items;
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
