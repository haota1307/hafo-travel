"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useGetSession } from "@/features/auth/auth.queries";
import { getInquiryContactSchema } from "@/features/inquiries/inquiry-contact.schema";
import { useSubmitInquiry } from "@/features/inquiries/inquiries.queries";
import { getUserName } from "@/features/users/users-ui";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { HttpError } from "@/lib/http";
import { PublicButton } from "./public-button";

export function ContactForm({
  retreatSlug,
  retreatName,
}: {
  retreatSlug?: string;
  retreatName?: string;
}) {
  const t = useTranslations("publicSite");
  const locale = useLocale();
  const { data: session } = useGetSession();
  const submission = useSubmitInquiry();
  const edited = useRef(new Set<string>());
  const ContactSchema = getInquiryContactSchema(t);
  const {
    register,
    handleSubmit,
    getValues,
    resetField,
    formState: { errors },
  } = useForm<z.infer<typeof ContactSchema>>({
    resolver: zodResolver(ContactSchema),
    defaultValues: { name: "", email: "", phoneNumber: "", message: "" },
  });

  useEffect(() => {
    const user = session?.user;
    const defaults = {
      name: user ? getUserName(user, locale) : "",
      email: user?.email ?? "",
      phoneNumber: user?.phoneNumber ?? "",
    };

    for (const key of ["name", "email", "phoneNumber"] as const) {
      if (!edited.current.has(key)) {
        resetField(key, { defaultValue: defaults[key] });
      }
    }
  }, [session, locale, resetField]);

  return (
    <form
      className="contact-form"
      data-anim="contacts-form"
      noValidate
      onChange={(event) => {
        if (event.target instanceof HTMLInputElement) {
          edited.current.add(event.target.name);
        }
      }}
      onSubmit={handleSubmit((values) => {
        submission.mutate(
          {
            ...values,
            email: values.email || undefined,
            phoneNumber: values.phoneNumber || undefined,
            retreatSlug,
          },
          {
            onSuccess: () => {
              if (getValues("message").trim() === values.message) {
                resetField("message");
              }

              toast.add({ type: "success", title: t("contactSent") });
            },
            onError: (error) =>
              toast.add({
                type: "error",
                title: t(
                  error instanceof HttpError && error.status === 429
                    ? "contactRateLimited"
                    : "contactFailed",
                ),
              }),
          },
        );
      })}
    >
      <FieldGroup>
        {retreatName && <p>{t("inquiryRetreat", { name: retreatName })}</p>}
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="public-name">
            {t("name")}{" "}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Input
            id="public-name"
            autoComplete="name"
            required
            maxLength={256}
            placeholder={t("name")}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "public-name-error" : undefined}
            {...register("name")}
          />
          <FieldError id="public-name-error" errors={[errors.name]} />
        </Field>
        <div className="contact-form-row">
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="public-email">{t("email")}</FieldLabel>
            <Input
              id="public-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              placeholder={t("emailPlaceholder")}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "public-email-error" : undefined}
              {...register("email")}
            />
            <FieldError id="public-email-error" errors={[errors.email]} />
          </Field>
          <Field data-invalid={Boolean(errors.phoneNumber)}>
            <FieldLabel htmlFor="public-phone">{t("phoneNumber")}</FieldLabel>
            <Input
              id="public-phone"
              type="tel"
              autoComplete="tel"
              maxLength={32}
              placeholder={t("phoneNumber")}
              aria-invalid={Boolean(errors.phoneNumber)}
              aria-describedby={
                errors.phoneNumber ? "public-phone-error" : undefined
              }
              {...register("phoneNumber", { deps: ["email"] })}
            />
            <FieldError id="public-phone-error" errors={[errors.phoneNumber]} />
          </Field>
        </div>
        <Field data-invalid={Boolean(errors.message)}>
          <FieldLabel htmlFor="public-message">{t("message")}</FieldLabel>
          <Textarea
            id="public-message"
            rows={5}
            maxLength={5000}
            placeholder={t("message")}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={
              errors.message ? "public-message-error" : undefined
            }
            {...register("message")}
          />
          <FieldError id="public-message-error" errors={[errors.message]} />
        </Field>
        <PublicButton
          type="submit"
          className="self-start"
          disabled={submission.isPending}
        >
          {t(submission.isPending ? "contactSending" : "submit")}
        </PublicButton>
      </FieldGroup>
    </form>
  );
}
