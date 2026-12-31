import { z } from "zod";
import { maxContentLength } from "./read-document";

export const LocaleSchema = z.enum(["vi", "en"]);
export const StatusSchema = z.enum(["ready", "disabled", "failed", "empty"]);

const source = z.object({
  title: z.string(),
  kind: z.enum(["manual", "tour", "page"]),
  path: z.union([z.literal(""), z.string().regex(/^\/(?!\/)[^\\\s]*$/)]),
});

const item = source.extend({
  id: z.string().regex(/^\d+$/),
  locale: LocaleSchema,
  status: StatusSchema,
  chunks: z.int().nonnegative(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export type KnowledgeItem = z.infer<typeof item>;

export const KnowledgeListSchema = z.object({ items: z.array(item) });

export const KnowledgeDetailSchema = z.object({ item, content: z.string() });

export const DraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  locale: LocaleSchema,
  content: z.string().trim().min(1).max(maxContentLength),
});

export type KnowledgeDraft = z.infer<typeof DraftSchema>;

export const bulkSelectionLimit = 50;

export const BulkSelectionSchema = z.object({
  items: z
    .array(item.pick({ id: true, updatedAt: true }))
    .min(1)
    .max(bulkSelectionLimit)
    .refine(
      (items) => new Set(items.map(({ id }) => id)).size === items.length,
    ),
});

export type BulkStatusChange = z.infer<typeof BulkSelectionSchema> & {
  action: "bulkStatus";
  status: "enable" | "disable";
};

export type KnowledgeChange =
  | { action: "save"; id?: string; draft: KnowledgeDraft }
  | BulkStatusChange
  | { action: "delete" | "enable" | "disable" | "sync"; id: string };

export const KnowledgeQuerySchema = z.object({
  query: z.string().trim().min(1).max(400),
  locale: LocaleSchema,
});

export type KnowledgeQuery = z.infer<typeof KnowledgeQuerySchema>;

export const KnowledgeResultsSchema = z.object({
  items: z
    .array(source.extend({ excerpt: z.string(), similarity: z.number() }))
    .max(4),
});

export type KnowledgeMatch = z.infer<
  typeof KnowledgeResultsSchema
>["items"][number];
