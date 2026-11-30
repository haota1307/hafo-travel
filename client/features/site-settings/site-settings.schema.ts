import { z } from "zod";

const email = z.email();
const httpUrl = z.url({ protocol: /^https?$/ });

const optionalUrl = z
  .string()
  .trim()
  .refine((value) => !value || httpUrl.safeParse(value).success, "url");

export const SiteSettingsFormSchema = z.object({
  name: z.string().trim().min(1, "required"),
  taglineVi: z.string().trim(),
  taglineEn: z.string().trim(),
  phone: z.string().trim(),
  email: z
    .string()
    .trim()
    .refine((value) => !value || email.safeParse(value).success, "email"),
  address: z.string().trim(),
  mapUrl: optionalUrl,
  zaloUrl: optionalUrl,
  facebookUrl: optionalUrl,
  titleVi: z.string().trim(),
  titleEn: z.string().trim(),
  descriptionVi: z.string().trim(),
  descriptionEn: z.string().trim(),
});

export type SiteSettingsFormValues = z.infer<typeof SiteSettingsFormSchema>;
