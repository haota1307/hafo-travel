import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import http from "@/lib/http";
import {
  DeleteDeparturesResultSchema,
  DepartureBatchSchema,
  DepartureListSchema,
  DepartureSchema,
  DepartureTourOptionsSchema,
  UpdateDepartureStatusResultSchema,
  UpdateDepartureStatusSchema,
  WriteDepartureSchema,
  type DepartureListInput,
  type UpdateDepartureStatus,
  type WriteDeparture,
} from "./departures.schema";

const departuresPath = "/departures";

function localized(path: string, locale: string) {
  return `${path}?${new URLSearchParams({ locale })}`;
}

function detailPath(id: string) {
  return `${departuresPath}/${encodeURIComponent(id)}`;
}

export const departuresApiRequest = {
  async list(input: DepartureListInput, signal: AbortSignal) {
    const { locale, page, limit, search, status, upcoming, sort } = input;
    const query = new URLSearchParams({
      locale,
      page: String(page),
      limit: String(limit),
      ...sort,
    });

    if (search) {
      query.set("search", search);
    }
    if (status) {
      query.set("status", status);
    }
    if (upcoming) {
      query.set("upcoming", "true");
    }

    const { payload } = await http.getAuthenticated(
      `${departuresPath}?${query}`,
      {
        signal,
      },
    );

    return DepartureListSchema.parse(payload);
  },

  async get(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      localized(detailPath(id), locale),
      { signal },
    );

    return DepartureSchema.parse(payload);
  },

  async tours(locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      localized(`${departuresPath}/tours`, locale),
      { signal },
    );

    return DepartureTourOptionsSchema.parse(payload).items;
  },

  async create(input: WriteDeparture, locale: string, actorId: string) {
    return idempotentPost(
      localized(departuresPath, locale),
      WriteDepartureSchema.parse(input),
      DepartureSchema.parse,
      { actorId },
    );
  },

  resetCreate(locale: string, actorId: string) {
    resetCreateKey(localized(departuresPath, locale), actorId);
  },

  async update(id: string, input: WriteDeparture, locale: string) {
    const { payload } = await http.patch(
      localized(detailPath(id), locale),
      WriteDepartureSchema.parse(input),
    );

    return DepartureSchema.parse(payload);
  },

  async updateStatus(input: UpdateDepartureStatus) {
    const { payload } = await http.patch(
      `${departuresPath}/bulk-status`,
      UpdateDepartureStatusSchema.parse(input),
    );

    return UpdateDepartureStatusResultSchema.parse(payload);
  },

  async deleteMany(ids: string[]) {
    const { payload } = await http.post(
      `${departuresPath}/bulk-delete`,
      DepartureBatchSchema.parse({ ids }),
    );

    return DeleteDeparturesResultSchema.parse(payload);
  },
};
