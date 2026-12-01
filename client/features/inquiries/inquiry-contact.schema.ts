import type { useTranslations } from "next-intl";
import { z } from "zod";
import { isPhoneNumber } from "@/lib/phone-number";

export function getInquiryContactSchema(
  t: ReturnType<typeof useTranslations<"publicSite">>,
) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t("nameRequired"))
        .max(256, t("nameTooLong", { max: 256 })),
      email: z
        .string()
        .trim()
        .pipe(
          z
            .email(t("emailInvalid"))
            .max(254, t("emailTooLong", { max: 254 }))
            .or(z.literal("")),
        ),
      phoneNumber: z
        .string()
        .trim()
        .refine((value) => !value || isPhoneNumber(value), t("phoneInvalid")),
      message: z
        .string()
        .trim()
        .max(5000, t("messageTooLong", { max: 5000 })),
    })
    .refine((values) => Boolean(values.email || values.phoneNumber), {
      path: ["email"],
      message: t("contactChannelRequired"),
    });
}
