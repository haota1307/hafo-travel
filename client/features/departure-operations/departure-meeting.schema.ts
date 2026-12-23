import { z } from "zod";

export const DepartureMeetingSchema = z.object({
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  locationName: z.string().trim().min(1).max(160),
  address: z.string().trim().min(1).max(300),
  mapsUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).optional(),
  contactPhone: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(40)
        .regex(/^\+?[\d .()-]+$/)
        .regex(/\d/),
    ])
    .optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type DepartureMeeting = z.infer<typeof DepartureMeetingSchema>;
