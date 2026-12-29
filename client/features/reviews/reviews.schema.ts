import { z } from "zod";
import { PublicTourReviewsSchema } from "@/features/tours/tours.schema";

export const ReviewStatusSchema = z.enum([
  "public",
  "suspended",
  "hidden",
  "pending_review",
]);

export const ReviewActionFormSchema = z.object({
  text: z.string().trim().min(1),
});

export type ReviewActionForm = z.infer<typeof ReviewActionFormSchema>;

export const ReviewReplySchema = z.object({
  reply: ReviewActionFormSchema.shape.text,
});

export type ReviewReply = z.infer<typeof ReviewReplySchema>;

export const ReviewModerationSchema = z.object({
  action: z.enum(["hide", "restore"]),
  reason: ReviewActionFormSchema.shape.text,
});

export type ReviewModeration = z.infer<typeof ReviewModerationSchema>;

const ReviewSchema = PublicTourReviewsSchema.shape.items
  .unwrap()
  .element.extend({
    bookingId: z.uuid(),
    bookingCode: z.string(),
    tourId: z.uuid(),
    tourTitle: z.string(),
    status: ReviewStatusSchema,
    moderationReason: z.string().optional(),
  });

export const ReviewListSchema = z.object({
  total: z.int().nonnegative(),
  summary: PublicTourReviewsSchema.shape.summary,
  tours: z.array(z.object({ id: z.uuid(), title: z.string() })).default([]),
  items: z.array(ReviewSchema).default([]),
});

export type Review = z.infer<typeof ReviewSchema>;

export type ReviewList = z.infer<typeof ReviewListSchema>;

export const ReviewListQuerySchema = z.object({
  locale: z.enum(["vi", "en"]),
  page: z.int().positive(),
  limit: z.int().positive().max(100),
  search: z.string().max(100),
  tourId: z.uuid().optional(),
  rating: z.enum(["1", "2", "3", "4", "5"]).optional(),
  status: ReviewStatusSchema.optional(),
  createdFrom: z.iso.date().optional(),
  createdTo: z.iso.date().optional(),
  sortBy: z.enum(["tourTitle", "rating", "createdAt"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type ReviewListQuery = z.infer<typeof ReviewListQuerySchema>;
