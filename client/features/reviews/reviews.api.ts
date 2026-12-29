import http from "@/lib/http";
import {
  ReviewListSchema,
  ReviewReplySchema,
  ReviewModerationSchema,
  type ReviewModeration,
  type ReviewListQuery,
  type ReviewReply,
} from "./reviews.schema";

export const reviewsApi = {
  async list(filters: ReviewListQuery, signal: AbortSignal) {
    const query = new URLSearchParams();

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        query.set(key, String(value));
      }
    }

    const { payload } = await http.getAuthenticated(`/reviews?${query}`, {
      signal,
    });

    return ReviewListSchema.parse(payload);
  },

  async reply(id: string, body: ReviewReply) {
    const { payload } = await http.post(`/reviews/${id}/reply`, body);

    return ReviewReplySchema.parse(payload);
  },

  async moderate(id: string, body: ReviewModeration) {
    const { payload } = await http.post(`/reviews/${id}/moderation`, body);

    return ReviewModerationSchema.parse(payload);
  },
};
