import { z } from "zod";
import http from "@/lib/http";
import {
  ManagedAgePolicyListSchema,
  AgePolicySchema,
  type AgePolicyForm,
} from "./age-policies.schema";

import { TourUsageSchema } from "./destinations.schema";

const path = "/age-policies";

export const agePoliciesApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path, { signal });

    return ManagedAgePolicyListSchema.parse(payload).items;
  },

  async usage(id: string, locale: string, signal: AbortSignal) {
    const query = new URLSearchParams({ locale });
    const { payload } = await http.getAuthenticated(
      `${path}/${id}/usage?${query}`,
      { signal },
    );

    return TourUsageSchema.parse(payload);
  },

  async save({
    id,
    values,
    confirmDuplicateAges = false,
  }: {
    id?: string;
    values: AgePolicyForm;
    confirmDuplicateAges?: boolean;
  }) {
    const body = { ...values, confirmDuplicateAges };
    const { payload } = id
      ? await http.put(`${path}/${id}`, body)
      : await http.post(path, body);

    return AgePolicySchema.parse(payload);
  },

  async setDefault(id: string) {
    const { payload } = await http.put(`${path}/${id}/default`);

    return AgePolicySchema.parse(payload);
  },

  async delete(id: string) {
    const { payload } = await http.delete(`${path}/${id}`);

    return z.object({ id: z.uuid() }).parse(payload);
  },
};
