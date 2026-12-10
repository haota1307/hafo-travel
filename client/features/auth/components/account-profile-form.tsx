"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { PublicButton } from "@/features/public-site/components/public-button";
import { fullNameMaxLength } from "@/lib/full-name";
import { useUpdateCustomerProfile } from "../auth.queries";
import {
  UpdateCustomerProfileSchema,
  type Session,
  type UpdateCustomerProfileInput,
} from "../auth.schema";

const fields = [
  {
    name: "fullName",
    type: "text",
    autoComplete: "name",
    maxLength: undefined,
  },
  { name: "phoneNumber", type: "tel", autoComplete: "tel", maxLength: 32 },
] as const;

export function AccountProfileForm({ user }: { user: Session["user"] }) {
  const t = useTranslations("auth");
  const publicSite = useTranslations("publicSite");
  const update = useUpdateCustomerProfile(user.userId);
  const editable = user.roles[0].name === "client";
  const values = {
    fullName: user.fullName,
    phoneNumber: user.phoneNumber ?? "",
  };
  const schema = z
    .object({
      fullName: z.string(),
      phoneNumber: z.string(),
    })
    .transform((draft) => {
      const changes: UpdateCustomerProfileInput = {};

      for (const { name } of fields) {
        if (draft[name] !== values[name]) {
          changes[name] = draft[name];
        }
      }

      return changes;
    })
    .pipe(UpdateCustomerProfileSchema);
  const form = useForm({
    resolver: zodResolver(schema, {
      error: ({ path }) => {
        if (path?.[0] === "phoneNumber") {
          return publicSite("phoneInvalid");
        }
        if (path?.[0] === "fullName") {
          return t("nameRule", { max: fullNameMaxLength });
        }

        return t("profileSaveFailed");
      },
    }),
    values,
    resetOptions: { keepDirtyValues: true, keepErrors: true },
  });
  const { dirtyFields, errors } = form.formState;
  const submit = form.handleSubmit((changes) => {
    if (!editable || update.isPending) {
      return;
    }

    update.mutate(changes, {
      onSuccess: (profile) => {
        form.reset({ ...profile, phoneNumber: profile.phoneNumber ?? "" });
        toast.add({ type: "success", title: t("profileSaved") });
      },
      onError: () => form.setError("root", { message: t("profileSaveFailed") }),
    });
  });

  return (
    <form noValidate onSubmit={submit}>
      <fieldset disabled={update.isPending}>
        <FieldGroup>
          {fields.map(({ name, type, autoComplete, maxLength }) => {
            const id = `account-${name}`;
            const error = errors[name];
            const isPhone = name === "phoneNumber";
            const required = editable && !isPhone;

            return (
              <Field key={name} data-invalid={Boolean(error)}>
                <FieldLabel htmlFor={id}>
                  {isPhone ? publicSite("phoneNumber") : t(name)}
                  {required && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
                </FieldLabel>
                <Input
                  id={id}
                  type={type}
                  autoComplete={autoComplete}
                  readOnly={!editable}
                  required={required}
                  maxLength={maxLength}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${id}-error` : undefined}
                  {...form.register(name)}
                />
                <FieldError id={`${id}-error`} errors={[error]} />
              </Field>
            );
          })}
          <Field>
            <FieldLabel htmlFor="account-email">{t("email")}</FieldLabel>
            <Input
              id="account-email"
              type="email"
              autoComplete="email"
              value={user.email}
              disabled
            />
          </Field>
          <FieldError>{errors.root?.message}</FieldError>
          {editable && (
            <PublicButton
              type="submit"
              className="self-start"
              withArrow={false}
              disabled={update.isPending || !Object.keys(dirtyFields).length}
            >
              {t(update.isPending ? "profileSaving" : "profileSave")}
            </PublicButton>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  );
}
