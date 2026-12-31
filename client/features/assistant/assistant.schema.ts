import { PublicDepartureQuoteSchema } from "@/features/cart/cart.schema";
import { z } from "zod";

const publicPath = z.string().regex(/^\/(?!\/)[^\\\s]*$/);

const PreferenceSchema = z.object({ id: z.uuid(), text: z.string() });

export type Preference = z.infer<typeof PreferenceSchema>;

export const PreferencesSchema = z.object({ items: z.array(PreferenceSchema) });

export const ReplySchema = z.object({
  text: z.string(),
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

export const ConversationSchema = z.object({
  turns: z.array(z.object({ message: z.string(), reply: ReplySchema })),
  summary: z.string().max(1000).default(""),
});

export type Conversation = z.infer<typeof ConversationSchema>;

export type AssistantReply = z.infer<typeof ReplySchema>;

export const HistorySchema = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string() })),
});
