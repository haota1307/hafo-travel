import { z } from "zod";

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
const cardProperty = z.object({ label: text, detail: text });
const included = z.array(
  z.object({
    items: z.array(z.object({ icon: text, label: text })).default([]),
  }),
);

export const TourPageSchema = z.object({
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
  itinerary: z.array(z.object({ title: text, description: text })).default([]),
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

export const TourDetailSchema = z.object({
  tour: TourSummarySchema,
  locale: TourLocaleSchema,
  version: z.int().nonnegative(),
  page: TourPageSchema.optional(),
});

export const CreateTourSchema = z.object({
  title: z.string().trim().min(1).max(256),
  locationLabel: z.string().trim().min(1).max(256),
  durationDays: z.int().min(1).max(365),
});

export const PublicTourCardSchema = z.object({
  slug: z.string(),
  title: lines,
  properties: z.array(cardProperty).default([]),
  image: TourImageSchema.optional(),
  fromPriceVnd: z.int().nonnegative().optional(),
});

export const PublicTourListSchema = z.object({
  items: z.array(PublicTourCardSchema).default([]),
});

export const PublicTourDetailSchema = z.object({
  slug: z.string(),
  page: TourPageSchema,
  publishedLocales: z.array(TourLocaleSchema).default([]),
  departures: z
    .array(
      z.object({
        departureDate: z.iso.date(),
        priceVnd: z.int().nonnegative(),
      }),
    )
    .default([]),
  fromPriceVnd: z.int().nonnegative().optional(),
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
