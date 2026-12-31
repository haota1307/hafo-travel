import { PublicDepartureQuoteSchema } from "@/features/cart/cart.schema";
import { z } from "zod";

const publicPath = z.string().regex(/^\/(?!\/)[^\\\s]*$/);

const PreferenceSchema = z.object({ id: z.uuid(), text: z.string() });

export type Preference = z.infer<typeof PreferenceSchema>;

export const PreferencesSchema = z.object({ items: z.array(PreferenceSchema) });

export const ReplySchema = z.object({
  text: z.string(),
  comparison: z
    .object({
      items: z
        .array(
          z.object({
            position: z.number().int().min(1).max(3),
            title: z.string(),
            path: publicPath,
            durationDays: z.number().optional(),
            highlight: z.string().optional(),
            averageRating: z.number().min(1).max(5).optional(),
            reviewCount: z.number().int().nonnegative(),
            departureDate: z.string().optional(),
            priceVnd: z.number().nonnegative().optional(),
            remainingSeats: z.number().int().nonnegative().optional(),
            totalVnd: z.number().nonnegative().optional(),
            issue: PublicDepartureQuoteSchema.shape.issue,
          }),
        )
        .min(2)
        .max(3),
    })
    .nullish(),
  tours: z
    .array(
      z.object({
        title: z.string(),
        path: publicPath,
        slug: z.string(),
        fromPriceVnd: z.number().optional(),
        departureDate: z.string().optional(),
        departureId: z.string().optional(),
      }),
    )
    .max(3)
    .default([]),
  sources: z
    .array(z.object({ title: z.string(), path: publicPath }))
    .max(4)
    .default([]),
  quotes: z.array(PublicDepartureQuoteSchema).max(3).default([]),
  preference: PreferenceSchema.nullish(),
  contact: z.boolean().optional(),
});

export const AssistantResponseSchema = z.object({
  reply: ReplySchema,
  conversationId: z.uuid().optional(),
  summary: z.string().optional(),
});

export const ProgressSchema = z.union([
  z.object({
    stage: z.enum([
      "search_tours",
      "compare_tours",
      "compare_group",
      "quote_departure",
      "retrieve_knowledge",
      "suggest_preference",
    ]),
  }),
  z.object({ delta: z.string() }),
]);

export type ChatProgress = z.infer<typeof ProgressSchema>;

export const ConversationSchema = z.object({
  turns: z.array(z.object({ message: z.string(), reply: ReplySchema })),
  summary: z.string().max(4096).default(""),
});

export type Conversation = z.infer<typeof ConversationSchema>;

export type AssistantReply = z.infer<typeof ReplySchema>;

export const HistorySchema = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string() })),
});
