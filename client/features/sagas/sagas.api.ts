import http from "@/lib/http";

import {
  OperationProgressSchema,
  type OperationScope,
  SagaDetailSchema,
  SagaDecisionSchema,
  SagaInterventionSchema,
  type SagaDecision,
  SagaPageSchema,
  type SagaListParams,
} from "./sagas.schema";

export const sagasApiRequest = {
  async progress(scope: OperationScope, id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/sagas/status/${scope}/${encodeURIComponent(id)}`,
      { signal },
    );

    return OperationProgressSchema.parse(payload).items;
  },

  async retryAdjustment(id: string, step: string) {
    await http.post(
      `/sagas/adjustments/${encodeURIComponent(id)}/${encodeURIComponent(step)}/retry`,
      {},
    );
  },

  async intervene(id: string, decision: SagaDecision) {
    const { payload } = await http.post(
      `/sagas/${encodeURIComponent(id)}/interventions`,
      SagaDecisionSchema.parse(decision),
    );

    return SagaInterventionSchema.parse(payload);
  },

  async detail(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/sagas/${encodeURIComponent(id)}`,
      { signal },
    );

    return SagaDetailSchema.parse(payload);
  },

  async list(
    { page, limit, search, names, statuses, from, to }: SagaListParams,
    signal: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });

    if (search) {
      params.set("search", search);
    }
    if (from) {
      params.set("from", new Date(`${from}T00:00:00+07:00`).toISOString());
    }
    if (to) {
      params.set("to", new Date(`${to}T23:59:59.999+07:00`).toISOString());
    }

    for (const name of names) {
      params.append("names", name);
    }

    for (const status of statuses) {
      params.append("statuses", status);
    }

    const { payload } = await http.getAuthenticated(`/sagas?${params}`, {
      signal,
    });

    return SagaPageSchema.parse(payload);
  },
};
