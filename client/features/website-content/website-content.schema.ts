import { z } from "zod";
import type { Experience } from "@/features/public-site/data/experiences";

export const maxContentBlocks = 100;

export const ContentLocaleSchema = z.enum(["vi", "en"]);

export const ContentKindSchema = z.enum(["builtin", "page"]);

export const ContentStatusSchema = z.enum(["missing", "draft", "published"]);

export const ContentSortSchema = z.object({
  sortBy: z.enum(["title", "path", "ownerName", "vi", "en"]),
  sortOrder: z.enum(["asc", "desc"]),
});

export const ContentBlockSchema = z.object({
  id: z.string(),
  type: z.string(),
  hidden: z.boolean(),
  title: z.string(),
  text: z.string(),
  image: z.string(),
  fields: z.record(z.string(), z.string()),
  items: z.array(z.record(z.string(), z.string())),
  links: z.array(
    z.object({ label: z.string(), href: z.string(), pageId: z.string() }),
  ),
});

export const ContentDataSchema = z.object({
  title: z.string(),
  slug: z.string(),
  description: z.string(),
  blocks: z.array(ContentBlockSchema),
});

export const ContentSummarySchema = z.object({
  id: z.string(),
  key: z.string(),
  kind: ContentKindSchema,
  title: z.string(),
  path: z.string(),
  ownerId: z.string().nullable(),
  ownerName: z.string().nullable(),
  archived: z.boolean(),
  locales: z.array(
    z.object({
      locale: ContentLocaleSchema,
      version: z.number().int().nonnegative(),
      publishedVersion: z.number().int().nonnegative().nullable(),
    }),
  ),
  updatedAt: z.string(),
});

export const ContentDetailSchema = z.object({
  summary: ContentSummarySchema,
  locale: ContentLocaleSchema,
  version: z.number().int().nonnegative(),
  page: ContentDataSchema.nullable(),
});

export const ContentListSchema = z.object({
  items: z.array(ContentSummarySchema),
  total: z.number().int().nonnegative(),
});

export const PublicContentSchema = z.object({
  id: z.string(),
  key: z.string(),
  locale: ContentLocaleSchema,
  page: ContentDataSchema,
  path: z.string(),
  localizedPaths: z.partialRecord(ContentLocaleSchema, z.string()),
  redirect: z.boolean(),
});

export const ContentOwnersSchema = z.array(
  z.object({ id: z.string(), name: z.string() }),
);

export const ContentLinksSchema = z.record(z.string(), z.string());

export type ContentLocale = z.infer<typeof ContentLocaleSchema>;

export type ContentKind = z.infer<typeof ContentKindSchema>;

export type ContentStatus = z.infer<typeof ContentStatusSchema>;

export type ContentBlock = z.infer<typeof ContentBlockSchema>;

export type ContentData = z.infer<typeof ContentDataSchema>;

export type ContentSummary = z.infer<typeof ContentSummarySchema>;

export type ContentDetail = z.infer<typeof ContentDetailSchema>;

export type PublicContent = z.infer<typeof PublicContentSchema>;

export type ContentListParams = {
  locale: ContentLocale;
  page: number;
  limit: number;
  search?: string;
  viStatus?: ContentStatus[];
  enStatus?: ContentStatus[];
  ownerId?: string | string[];
  archived?: boolean;
  includeDeleted?: boolean;
} & Partial<z.infer<typeof ContentSortSchema>>;

export function moveContentItem<T>(items: T[], from: number, to: number) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return items;
  }

  const next = items.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  return next;
}

export function experienceItems(
  block?: ContentBlock,
): Experience[] | undefined {
  return block?.items.map((item) => ({
    name: item.name || "",
    specialty: item.specialty || "",
    location: item.location || "",
    setting: item.setting || "",
    pace: item.pace || "",
    image: item.image || "",
    bio: (item.bio || "").split("\n\n").filter(Boolean),
  }));
}
