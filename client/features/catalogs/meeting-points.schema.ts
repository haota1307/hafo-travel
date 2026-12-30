import { z } from "zod";

export const MeetingPointFormSchema = z.object({
  nameVi: z.string().trim().min(1).max(160),
  nameEn: z.string().trim().max(160),
  address: z.string().trim().min(1).max(300),
  mapsUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1000)]),
  directionsVi: z.string().trim().min(1).max(1000),
  directionsEn: z.string().trim().max(1000),
  active: z.boolean(),
});

export const MeetingPointSchema = MeetingPointFormSchema.extend({
  id: z.uuid(),
});

export const MeetingPointOptionSchema = MeetingPointSchema.omit({
  active: true,
});

export const MeetingPointOptionsSchema = z.object({
  items: z.array(MeetingPointOptionSchema),
});

export type MeetingPointOption = z.infer<typeof MeetingPointOptionSchema>;

export const MeetingPointListSchema = z.object({
  items: z.array(
    MeetingPointSchema.extend({ usageCount: z.int().nonnegative() }),
  ),
});

export type ManagedMeetingPoint = z.infer<
  typeof MeetingPointListSchema
>["items"][number];

export const DepartureUsageSchema = z.object({
  total: z.int().nonnegative(),
  items: z.array(
    z.object({
      id: z.uuid(),
      code: z.string(),
      title: z.string(),
      departureDate: z.iso.date(),
    }),
  ),
});

export type MeetingPointForm = z.infer<typeof MeetingPointFormSchema>;

export type MeetingPoint = z.infer<typeof MeetingPointSchema>;
