"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reviewsApi } from "./reviews.api";
import type {
  ReviewListQuery,
  ReviewModeration,
  ReviewReply,
} from "./reviews.schema";

export type ReviewReader = { actorId: string; roleId: string };

export function useReviews(
  reader: ReviewReader,
  filters: ReviewListQuery,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["reviews", reader, filters],
    queryFn: ({ signal }) => reviewsApi.list(filters, signal),
    enabled,
  });
}

export function useReviewAction(id: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (body: ReviewReply | ReviewModeration) => {
      if ("reply" in body) {
        return reviewsApi.reply(id, body);
      }

      return reviewsApi.moderate(id, body);
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["reviews"] }),
        client.invalidateQueries({ queryKey: ["tours", "public"] }),
        client.invalidateQueries({ queryKey: ["customer-bookings"] }),
      ]);
    },
  });
}
