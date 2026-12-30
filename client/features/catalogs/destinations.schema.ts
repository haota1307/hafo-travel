import { z } from "zod";
import { TourImageSchema } from "@/features/tours/tours.schema";

export const DestinationFormSchema = z.object({
  nameVi: z.string().trim().min(1).max(160),
  nameEn: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000),
  active: z.boolean(),
  image: TourImageSchema.optional(),
});

export const DestinationSchema = DestinationFormSchema.extend({ id: z.uuid() });

export const DestinationListSchema = z.object({
  items: z.array(
    DestinationSchema.extend({ usageCount: z.int().nonnegative() }),
  ),
});

export const TourUsageSchema = z.object({
  total: z.int().nonnegative(),
  items: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      locale: z.enum(["vi", "en"]).optional(),
    }),
  ),
});

export type DestinationForm = z.infer<typeof DestinationFormSchema>;

export type Destination = z.infer<typeof DestinationSchema>;

export type ManagedDestination = z.infer<
  typeof DestinationListSchema
>["items"][number];
