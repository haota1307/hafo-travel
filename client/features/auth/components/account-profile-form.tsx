"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { PublicButton } from "@/features/public-site/components/public-button";
import {
  avatarImageTypes,
  ProfileAvatar,
  useAvatarDraft,
} from "@/features/users/components/profile-avatar";
import { fullNameMaxLength } from "@/lib/full-name";
import { useUpdateCustomerProfile } from "../auth.queries";
import {
  CustomerProfileFieldsSchema,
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

export function AccountProfileForm({
  user,
  close,
}: {
  user: Session["user"];
  close: () => void;
}) {
  const t = useTranslations("auth");
  const publicSite = useTranslations("publicSite");
  const users = useTranslations("users");
  const images = useTranslations("siteSettings.images");
  const picker = useRef<HTMLInputElement>(null);
  const avatar = useAvatarDraft();
  const image = avatar.preview === null ? undefined : user.avatar;
  const update = useUpdateCustomerProfile(user.userId, avatar.file);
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
    .pipe(CustomerProfileFieldsSchema);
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
  const hasChanges =
    avatar.file !== undefined || Object.keys(dirtyFields).length > 0;
  const { leave, dialog } = useDiscardChanges(hasChanges);

  const submit = form.handleSubmit((changes) => {
    if (!editable || !hasChanges || update.isPending) {
      return;
    }

    update.mutate(changes, {
      onSuccess: () => {
        toast.add({ type: "success", title: t("profileSaved") });
        close();
      },
      onError: () => form.setError("root", { message: t("profileSaveFailed") }),
    });
  });

  return (
    <form noValidate onSubmit={submit}>
      {dialog}
      <fieldset disabled={update.isPending}>
        <FieldGroup>
          {editable && (
            <div className="grid gap-2">
              <div className="flex items-center gap-3">
                <ProfileAvatar
                  image={image}
                  preview={avatar.preview ?? undefined}
                  large
                />
                <div className="grid min-w-0 justify-items-start">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => picker.current?.click()}
                  >
                    <Camera aria-hidden="true" />
                    {users("changeAvatar")}
                  </Button>
                  {(image || avatar.preview) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() =>
                        user.avatar ? avatar.select(null) : avatar.reset()
                      }
                    >
                      <Trash2 aria-hidden="true" />
                      {users("removeAvatar")}
                    </Button>
                  )}
                </div>
                <input
                  hidden
                  type="file"
                  ref={picker}
                  accept={avatarImageTypes.join(",")}
                  onChange={(event) => {
                    const file = event.target.files?.[0];

                    if (file) {
                      avatar.select(file);
                    }

                    event.target.value = "";
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {images("requirements")}
              </p>
            </div>
          )}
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
            <div className="flex flex-wrap gap-2">
              <PublicButton
                type="submit"
                className="grow"
                withArrow={false}
                disabled={update.isPending || !hasChanges}
              >
                {t(update.isPending ? "profileSaving" : "profileSave")}
              </PublicButton>
              <PublicButton
                type="button"
                variant="outline"
                withArrow={false}
                onClick={() => leave(close)}
              >
                {t("profileCancel")}
              </PublicButton>
            </div>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  );
}
