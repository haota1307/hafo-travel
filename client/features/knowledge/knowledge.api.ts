import http from "@/lib/http";
import { z } from "zod";
import {
  BulkSelectionSchema,
  KnowledgeListSchema,
  KnowledgeDetailSchema,
  DraftSchema,
  type KnowledgeChange,
  KnowledgeResultsSchema,
  KnowledgeQuerySchema,
  type KnowledgeQuery,
} from "./knowledge.schema";

const path = "/knowledge";
const success = z.object({ ok: z.literal(true) });

function submit(change: KnowledgeChange) {
  if (change.action === "bulkStatus") {
    const endpoint =
      change.status === "enable" ? "/bulk-enable" : "/bulk-disable";

    return http.post(path + endpoint, BulkSelectionSchema.parse(change));
  }

  const target = path + "/" + change.id;

  switch (change.action) {
    case "save": {
      const draft = DraftSchema.parse(change.draft);

      return change.id ? http.put(target, draft) : http.post(path, draft);
    }
    case "delete":
      return http.delete(target);
    case "sync":
      return http.post(target + "/sync");
    case "enable":
    case "disable":
      return http.put(target + "/enabled", {
        enabled: change.action === "enable",
      });
  }
}

export const knowledgeApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path, { signal });

    return KnowledgeListSchema.parse(payload).items;
  },

  async read(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path + "/" + id, {
      signal,
    });

    return KnowledgeDetailSchema.parse(payload);
  },

  async write(change: KnowledgeChange) {
    const { payload } = await submit(change);

    return success.parse(payload);
  },

  async preview(query: KnowledgeQuery) {
    const { payload } = await http.post(
      path + "/preview",
      KnowledgeQuerySchema.parse(query),
    );

    return KnowledgeResultsSchema.parse(payload).items;
  },
};
