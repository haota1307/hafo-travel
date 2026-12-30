import { z } from "zod";

export const AgePolicyFormSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    childMinAge: z.int32().positive(),
    adultMinAge: z.int32().positive(),
    active: z.boolean(),
  })
  .refine(({ childMinAge, adultMinAge }) => adultMinAge > childMinAge, {
    path: ["adultMinAge"],
  });

export const AgePolicySchema = AgePolicyFormSchema.safeExtend({
  id: z.uuid(),
  isDefault: z.boolean(),
});

export const AgePolicyListSchema = z.object({
  items: z.array(AgePolicySchema),
});

export const ManagedAgePolicyListSchema = z.object({
  items: z.array(
    AgePolicySchema.safeExtend({ usageCount: z.int().nonnegative() }),
  ),
});

export type ManagedAgePolicy = z.infer<
  typeof ManagedAgePolicyListSchema
>["items"][number];

export type AgePolicyForm = z.infer<typeof AgePolicyFormSchema>;

export type AgePolicy = z.infer<typeof AgePolicySchema>;
