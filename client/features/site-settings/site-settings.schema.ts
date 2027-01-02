import { z } from "zod";
import { MediaImageSchema } from "@/features/media/media.schema";

const email = z.email();
const httpUrl = z.url({ protocol: /^https?$/ });

const text = (max: number) => z.string().trim().max(max, "length");

const optionalUrl = text(2048).refine((value) => {
  if (!value) {
    return true;
  }

  if (!/^https?:\/\//i.test(value) || !httpUrl.safeParse(value).success) {
    return false;
  }

  const { username, password } = new URL(value);

  return !username && !password;
}, "url");

export const SiteSettingsValuesSchema = z.object({
  name: text(120).min(1, "required"),
  taglineVi: text(160),
  taglineEn: text(160),
  phone: text(50),
  email: text(254).refine(
    (value) => !value || email.safeParse(value).success,
    "email",
  ),
  address: text(500),
  mapUrl: optionalUrl,
  zaloUrl: optionalUrl,
  facebookUrl: optionalUrl,
  titleVi: text(120),
  titleEn: text(120),
  descriptionVi: text(500),
  descriptionEn: text(500),
});

export type SiteSettingsValues = z.infer<typeof SiteSettingsValuesSchema>;

const savedImage = MediaImageSchema.nullish().transform(
  (image) => image ?? null,
);

const count = z.int().min(1).max(1000000);
export const assistantDefaults = {
  guestDailyLimit: 10,
  guestPerMinute: 4,
  guestIpDailyLimit: 40,
  userDailyLimit: 50,
  userPerMinute: 10,
};
const assistantSchema = z.object({
  guestDailyLimit: count,
  guestPerMinute: count,
  guestIpDailyLimit: count,
  userDailyLimit: count,
  userPerMinute: count,
});
export const SiteSettingsSchema = z.object({
  assistant: assistantSchema.nullish(),
  version: z.int().positive(),
  values: SiteSettingsValuesSchema,
  logo: savedImage,
  favicon: savedImage,
  sharingImage: savedImage,
});

export type SiteSettings = z.infer<typeof SiteSettingsSchema>;

const imageFields = {
  logo: MediaImageSchema.nullable(),
  favicon: MediaImageSchema.nullable(),
  sharingImage: MediaImageSchema.nullable(),
};

export type SiteSettingsImageField = keyof typeof imageFields;

export const SiteSettingsFormSchema = SiteSettingsValuesSchema.extend({
  ...imageFields,
  assistant: assistantSchema,
});

export type SiteSettingsFormValues = z.infer<typeof SiteSettingsFormSchema>;
