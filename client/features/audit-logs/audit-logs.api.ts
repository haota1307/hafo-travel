import http from "@/lib/http";

import { AuditPageSchema, type AuditListParams } from "./audit-logs.schema";

export const auditLogsApiRequest = {
  async list(
    { from, to, actions, search, page, limit, sort }: AuditListParams,
    signal: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...sort,
    });

    if (from) {
      params.set("from", from);
    }
    if (to) {
      params.set("to", to);
    }
    if (search) {
      params.set("search", search);
    }

    for (const action of actions) {
      params.append("actions", action);
    }

    const { payload } = await http.getAuthenticated(`/audit/events?${params}`, {
      signal,
    });

    return AuditPageSchema.parse(payload);
  },
};
