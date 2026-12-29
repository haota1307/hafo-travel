import http from "@/lib/http";
import {
  DestinationListSchema,
  DestinationSchema,
  type DestinationForm,
} from "./destinations.schema";

const path = "/destinations";

export const destinationsApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path, { signal });

    return DestinationListSchema.parse(payload).items;
  },

  async save({ id, values }: { id?: string; values: DestinationForm }) {
    const { nameVi, nameEn, description, active, image } = values;
    const body = {
      nameVi,
      nameEn,
      description,
      active,
      mediaId: image?.mediaId,
    };
    const { payload } = id
      ? await http.put(`${path}/${id}`, body)
      : await http.post(path, body);

    return DestinationSchema.parse(payload);
  },

  async delete(id: string) {
    const { payload } = await http.delete(`${path}/${id}`);

    return DestinationSchema.pick({ id: true }).parse(payload);
  },
};
