import { z } from "zod";
import { TourDepartureSchema } from "@/features/departures/departures.schema";

export const TourLocaleSchema = z.enum(["vi", "en"]);

export const TourStatusSchema = z.enum(["draft", "published"]);

export const TourListSortSchema = z.object({
  sortBy: z.enum(["title", "locationLabel", "durationDays", "vi", "en"]),
  sortOrder: z.enum(["asc", "desc"]),
});

export const TOUR_BULK_DELETE_LIMIT = 100;

export const BulkDeleteToursSchema = z.object({
  ids: z.array(z.uuidv4()).min(1).max(TOUR_BULK_DELETE_LIMIT),
});

export const BulkDeleteToursResultSchema = z.object({
  deleted: z.int().nonnegative(),
});

export const TourImageSchema = z.object({
  asset: z.string().optional(),
  mediaId: z.uuid().optional(),
  url: z.url({ protocol: /^https$/ }).optional(),
  width: z.int().positive().optional(),
  height: z.int().positive().optional(),
});

const text = z.string();
const lines = z.array(text).default([]);
const images = z.array(TourImageSchema).default([]);
export const tourBodySections = [
  "about",
  "included",
  "special",
  "full-program",
  "daily-schedule",
  "food",
  "team",
  "location",
  "excluded",
] as const;

export const repeatableBlockKinds = [
  "text",
  "image",
  "gallery",
  "image-text",
  "itinerary",
] as const;

const richLine = z.object({
  style: z.enum(["paragraph", "heading", "bullet", "number"]),
  runs: z
    .array(
      z.object({
        text,
        bold: z.boolean(),
        italic: z.boolean(),
        href: text,
      }),
    )
    .default([]),
});

const day = z.object({ title: text, description: text });

const blockSchema = z.object({
  id: text,
  kind: z.enum([...tourBodySections, ...repeatableBlockKinds]),
  title: text.default(""),
  hidden: z.boolean().default(false),
  variant: z.enum(["", "left", "right"]).default(""),
  text: z.array(richLine).default([]),
  images,
  caption: text.default(""),
  days: z.array(day).default([]),
});

const layoutSchema = z.object({
  hero: z.enum(["mosaic", "wide"]),
  relatedHidden: z.boolean().default(false),
  blocks: z.array(blockSchema).default([]),
});

export type TourRichLine = z.infer<typeof richLine>;

export type TourBlock = z.infer<typeof blockSchema>;

export type TourLayout = z.infer<typeof layoutSchema>;

export function newTourBlock(kind: TourBlock["kind"]): TourBlock {
  return blockSchema.parse({
    id: tourBodySections.some((section) => section === kind)
      ? kind
      : crypto.randomUUID(),
    kind,
    variant: kind === "image-text" ? "left" : "",
  });
}

export function getTourLayout(page: TourPage): TourLayout {
  return (
    page.layout ?? {
      hero: "mosaic",
      relatedHidden: false,
      blocks: tourBodySections.map(newTourBlock),
    }
  );
}

const departures = z.array(TourDepartureSchema).default([]);

const guestAgeSchema = z.int().min(1).max(0x7fffffff);

export const GuestAgeRulesSchema = z
  .object({ childMinAge: guestAgeSchema, adultMinAge: guestAgeSchema })
  .refine(({ childMinAge, adultMinAge }) => childMinAge < adultMinAge, {
    path: ["adultMinAge"],
  });

export const UpdateGuestAgeRulesSchema = z.object({
  guestAgeRules: GuestAgeRulesSchema.nullable(),
});

export const GuestAgeRulesResponseSchema = UpdateGuestAgeRulesSchema.extend({
  guestAgeRules: GuestAgeRulesSchema.nullable().default(null),
});

export type GuestAgeRules = z.infer<typeof GuestAgeRulesSchema>;

const cardProperty = z.object({ label: text, detail: text });
const included = z.array(
  z.object({
    items: z.array(z.object({ icon: text, label: text })).default([]),
  }),
);

export const TourPageSchema = z.object({
  layout: layoutSchema.optional(),
  title: text,
  description: text,
  headline: lines,
  locationLabel: text,
  durationDays: z.int().positive().optional(),
  dates: text,
  guests: text,
  images,
  coverImage: TourImageSchema.optional(),
  cardTitle: lines,
  cardProperties: z.array(cardProperty).default([]),
  about: lines,
  included: included.default([]),
  special: lines,
  program: z
    .object({ checkIn: text, checkOut: text, description: lines })
    .optional(),
  schedule: z.array(z.object({ time: text, description: text })).default([]),
  scheduleDescription: lines,
  itinerary: z.array(day).default([]),
  food: z
    .object({ description: lines, meals: lines, diets: lines, images })
    .optional(),
  team: z
    .array(
      z.object({
        name: text,
        role: text,
        bio: lines,
        image: TourImageSchema.optional(),
      }),
    )
    .default([]),
  meeting: z
    .object({
      address: lines,
      description: lines,
      image: TourImageSchema.optional(),
    })
    .optional(),
  excluded: z.array(z.object({ items: lines })).default([]),
  relatedSlugs: lines,
});

const TourLocaleStateSchema = z.object({
  locale: TourLocaleSchema,
  version: z.int().nonnegative(),
  publishedAt: z.string().optional(),
  hasUnpublishedChanges: z.boolean(),
});

const TourSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: text,
  locationLabel: text,
  durationDays: z.int().positive().optional(),
  locales: z.array(TourLocaleStateSchema).default([]),
});

export const TourListSchema = z.object({
  items: z.array(TourSummarySchema).default([]),
  total: z.int().nonnegative(),
  statusCounts: z
    .array(z.object({ status: TourStatusSchema, count: z.int().nonnegative() }))
    .default([]),
});

const publicTourPath = z
  .string()
  .regex(/^\/retreats\/[a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d*$/);

export const TourDetailSchema = z.object({
  departures,
  fromPriceVnd: z.int().nonnegative().optional(),
  guestAgeRules: GuestAgeRulesSchema.optional(),
  tour: TourSummarySchema,
  locale: TourLocaleSchema,
  version: z.int().nonnegative(),
  page: TourPageSchema.optional(),
  publicPath: publicTourPath.optional(),
});

export const CreateTourSchema = z.object({
  title: z.string().trim().min(1).max(256),
  locationLabel: z.string().trim().min(1).max(256),
  durationDays: z.int().min(1).max(365),
});

export const PublicTourCardSchema = z.object({
  slug: z.string(),
  publicPath: publicTourPath,
  title: lines,
  properties: z.array(cardProperty).default([]),
  image: TourImageSchema.optional(),
  fromPriceVnd: z.int().nonnegative().optional(),
});

export const PublicTourListSchema = z.object({
  items: z.array(PublicTourCardSchema).default([]),
});

const TourPageContentSchema = z.object({
  slug: z.string(),
  page: TourPageSchema,
  departures,
  fromPriceVnd: z.int().nonnegative().optional(),
  guestAgeRules: GuestAgeRulesSchema.optional(),
});

export const PublicTourDetailSchema = TourPageContentSchema.extend({
  publicPath: publicTourPath,
  publicPaths: z.partialRecord(TourLocaleSchema, publicTourPath),
  publishedLocales: z.array(TourLocaleSchema).default([]),
});

export type TourLocale = z.infer<typeof TourLocaleSchema>;
export type TourImage = z.infer<typeof TourImageSchema>;
export type TourPage = z.infer<typeof TourPageSchema>;
export type TourSummary = z.infer<typeof TourSummarySchema>;
export type TourLocaleState = z.infer<typeof TourLocaleStateSchema>;
export type TourDetail = z.infer<typeof TourDetailSchema>;
export type CreateTourInput = z.infer<typeof CreateTourSchema>;
export type PublicTourCard = z.infer<typeof PublicTourCardSchema>;
export type PublicTourDetail = z.infer<typeof PublicTourDetailSchema>;
export type TourPageContent = z.infer<typeof TourPageContentSchema>;
export type TourListParams = {
  locale: TourLocale;
  page: number;
  limit: number;
  search?: string;
  status?: z.infer<typeof TourStatusSchema>;
  sort?: z.infer<typeof TourListSortSchema>;
};

export function blankTourPage(durationDays?: number): TourPage {
  return {
    title: "",
    description: "",
    headline: [],
    locationLabel: "",
    durationDays,
    dates: "",
    guests: "",
    images: [],
    cardTitle: [],
    cardProperties: [],
    about: [],
    included: [],
    special: [],
    schedule: [],
    scheduleDescription: [],
    itinerary: [],
    team: [],
    excluded: [],
    relatedSlugs: [],
  };
}

export function toTourPageInput(page: TourPage) {
  function imageReference(image?: TourImage) {
    return image?.mediaId
      ? { mediaId: image.mediaId }
      : image?.asset
        ? { asset: image.asset }
        : undefined;
  }

  return {
    ...page,
    layout: page.layout && {
      ...page.layout,
      blocks: page.layout.blocks.map((block) => ({
        ...block,
        images: block.images.flatMap((image) => imageReference(image) ?? []),
      })),
    },
    coverImage: imageReference(page.coverImage),
    images: page.images.flatMap((image) => imageReference(image) ?? []),
    food: page.food && {
      ...page.food,
      images: page.food.images.flatMap((image) => imageReference(image) ?? []),
    },
    team: page.team.map((member) => ({
      ...member,
      image: imageReference(member.image),
    })),
    meeting: page.meeting && {
      ...page.meeting,
      image: imageReference(page.meeting.image),
    },
  };
}
