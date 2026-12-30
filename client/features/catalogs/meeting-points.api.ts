import http from "@/lib/http";
import {
  DepartureUsageSchema,
  MeetingPointListSchema,
  MeetingPointOptionsSchema,
  MeetingPointSchema,
  type MeetingPointForm,
} from "./meeting-points.schema";

const path = "/meeting-points";

export const meetingPointsApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path, { signal });

    return MeetingPointListSchema.parse(payload).items;
  },

  async usage(id: string, locale: string, signal: AbortSignal) {
    const query = new URLSearchParams({ locale });
    const { payload } = await http.getAuthenticated(
      `${path}/${id}/usage?${query}`,
      { signal },
    );

    return DepartureUsageSchema.parse(payload);
  },

  async options(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(`${path}/options`, {
      signal,
    });

    return MeetingPointOptionsSchema.parse(payload).items;
  },

  async save({ id, values }: { id?: string; values: MeetingPointForm }) {
    const { payload } = id
      ? await http.put(`${path}/${id}`, values)
      : await http.post(path, values);

    return MeetingPointSchema.parse(payload);
  },

  async delete(id: string) {
    const { payload } = await http.delete(`${path}/${id}`);

    return MeetingPointSchema.pick({ id: true }).parse(payload);
  },
};
