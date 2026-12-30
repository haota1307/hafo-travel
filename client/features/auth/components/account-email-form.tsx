"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { HttpError } from "@/lib/http";

import { useAccountAction } from "../auth.queries";
import { EmailActionSchema } from "../auth.schema";
import { AuthErrorToast } from "./auth-error-toast";
import { GoogleLoginButton } from "./google-login-button";

const resendDelayMs = 60_000;

export function AccountEmailForm({
  action,
}: {
  action: "register" | "forgot-password";
}) {
  const t = useTranslations("auth");
  const locale = useLocale() === "en" ? "en" : "vi";
  const mutation = useAccountAction();
  const [accepted, setAccepted] = useState<{
    email: string;
    resendAt: number;
  }>();
  const [canResend, setCanResend] = useState(false);
  const form = useForm({
    resolver: zodResolver(EmailActionSchema.pick({ email: true })),
    defaultValues: { email: "" },
  });

  const { dialog } = useDiscardChanges(form.formState.isDirty && !accepted);

  useEffect(() => {
    if (!accepted) {
      return;
    }

    const timer = window.setTimeout(
      () => setCanResend(true),
      Math.max(0, accepted.resendAt - Date.now()),
    );

    return () => window.clearTimeout(timer);
  }, [accepted]);

  const errorToast = mutation.isError && (
    <AuthErrorToast
      key={mutation.submittedAt}
      message={t(
        mutation.error instanceof HttpError && mutation.error.status === 429
          ? "limited"
          : "unavailable",
      )}
    />
  );

  function send(email: string) {
    mutation.mutate(
      { action, body: { email, locale } },
      {
        onSuccess: () => {
          setCanResend(false);
          setAccepted({ email, resendAt: Date.now() + resendDelayMs });
        },
      },
    );
  }

  if (accepted) {
    return (
      <div className="space-y-3">
        <p role="status">{t("checkInbox")}</p>
        <Button
          disabled={!canResend || mutation.isPending}
          onClick={() => send(accepted.email)}
          type="button"
          variant="outline"
        >
          {t("resendEmail")}
        </Button>
        {!canResend && (
          <p className="text-sm text-muted-foreground">
            {t("resendEmailWait")}
          </p>
        )}
        {errorToast}
      </div>
    );
  }

  return (
    <>
      <form noValidate onSubmit={form.handleSubmit(({ email }) => send(email))}>
        {dialog}
        <FieldGroup>
          <p>{t(action === "register" ? "registerHint" : "forgotHint")}</p>
          <Field>
            <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={!!form.formState.errors.email}
              {...form.register("email", {
                setValueAs: (value: string) => value.trim(),
              })}
            />
            {form.formState.errors.email && (
              <FieldError>{t("invalidEmail")}</FieldError>
            )}
          </Field>
          <Button disabled={mutation.isPending} type="submit">
            {t("sendLink")}
          </Button>
          {errorToast}
        </FieldGroup>
      </form>
      {action === "register" && <GoogleLoginButton text="signup_with" />}
    </>
  );
}
