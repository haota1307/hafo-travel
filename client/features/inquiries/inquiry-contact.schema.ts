import type { useTranslations } from "next-intl";
import { z } from "zod";
import { isPhoneNumber } from "@/lib/phone-number";

export const inquiryContactNameMaxLength = 256;

export function isInquiryContactNameLengthValid(name: string) {
  return [...name].length <= inquiryContactNameMaxLength;
}

export function getInquiryContactSchema(
  t: ReturnType<typeof useTranslations<"publicSite">>,
) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t("nameRequired"))
        .refine(
          isInquiryContactNameLengthValid,
          t("nameTooLong", { max: inquiryContactNameMaxLength }),
        ),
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
