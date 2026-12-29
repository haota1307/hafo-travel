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
  items: z.array(DestinationSchema),
});

export type DestinationForm = z.infer<typeof DestinationFormSchema>;

export type Destination = z.infer<typeof DestinationSchema>;
