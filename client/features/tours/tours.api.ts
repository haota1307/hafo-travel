import http, { HttpError } from "@/lib/http";
import {
  BulkDeleteToursResultSchema,
  BulkDeleteToursSchema,
  PublicTourDetailSchema,
  PublicTourListSchema,
  TourDetailSchema,
  TourListSchema,
  toTourPageInput,
  type CreateTourInput,
  type TourListParams,
  type TourLocale,
  type TourPage,
} from "./tours.schema";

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
  async create(input: CreateTourInput) {
    const { payload } = await http.post("/tours", input);

    return TourDetailSchema.parse(payload);
  },
  async deleteMany(ids: string[]) {
    const { payload } = await http.post(
      "/tours/bulk-delete",
      BulkDeleteToursSchema.parse({ ids }),
    );

    return BulkDeleteToursResultSchema.parse(payload);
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
  async publicDetail(slug: string, locale: string) {
    try {
      const { payload } = await http.get(
        `/public/tours/${encodeURIComponent(slug)}?${new URLSearchParams({ locale })}`,
        { cache: "no-store" },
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
