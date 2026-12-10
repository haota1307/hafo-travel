"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import type { ComponentType } from "react";
import { Controller, useForm } from "react-hook-form";

import { parseISO } from "date-fns";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { HttpError } from "@/lib/http";

import { getUserErrorKey, type UserLabels } from "../users-ui";
import type { useUpdateAccountProfile } from "../account-queries";
import type { useInviteUser } from "../users.queries";
import {
  todayForBirthDate,
  InviteUserFormSchema,
  getProfileFormSchema,
  type UserProfileUpdate,
  UserRoleFormSchema,
  type InternalUser,
  type UserInvitationResult,
} from "../users.schema";
import {
  UserNameFields,
  UserRoleField,
  UserTextField,
  useInternalRoleOptions,
} from "./user-fields";

export function showInvitationResult(
  { invitationDelivery }: UserInvitationResult,
  t: UserLabels,
) {
  const sent = invitationDelivery === "sent";

  toast.add({
    type: sent ? "success" : "warning",
    title: t(sent ? "invitationSent" : "invitationUnconfirmed"),
    description: sent ? undefined : t("invitationUnconfirmedDescription"),
  });
}

export function InviteUserForm({
  actorId,
  mutation,
  onDone,
  onCancel,
}: {
  actorId: string;
  mutation: ReturnType<typeof useInviteUser>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("users");
  const locale = useLocale();
  const roles = useInternalRoleOptions(actorId);
  const form = useForm({
    resolver: zodResolver(InviteUserFormSchema),
    defaultValues: { firstName: "", lastName: "", email: "", roleId: "" },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    mutation.mutate(
      { form: values, locale },
      {
        onSuccess: (result) => {
          showInvitationResult(result, t);
          onDone();
        },
        onError: (error) => {
          toast.add({
            type: "error",
            title: t(
              error instanceof HttpError && error.status === 409
                ? "errors.emailUsed"
                : getUserErrorKey(error),
            ),
          });
        },
      },
    );
  });

  return (
    <form noValidate className="grid gap-4" onSubmit={submit}>
      <UserNameFields
        firstName={{
          registration: form.register("firstName"),
          invalid: !!errors.firstName,
        }}
        lastName={{
          registration: form.register("lastName"),
          invalid: !!errors.lastName,
        }}
        disabled={mutation.isPending}
      />
      <UserTextField
        name="email"
        field={{
          registration: form.register("email"),
          invalid: !!errors.email,
        }}
        disabled={mutation.isPending}
      />
      <Controller
        name="roleId"
        control={form.control}
        render={({ field, fieldState }) => (
          <UserRoleField
            field={field}
            invalid={fieldState.invalid}
            roles={roles}
            disabled={mutation.isPending}
          />
        )}
      />
      <div className="flex justify-end gap-2 pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={mutation.isPending}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={mutation.isPending || roles.options.length === 0}
        >
          {t("sendInvitation")}
        </Button>
      </div>
    </form>
  );
}

export type SupportStaffFieldProps = {
  actorId: string;
  user: InternalUser;
  disabled: boolean;
  selection: {
    value: string;
    onChange: (value: string) => void;
    onBlur: () => void;
    invalid: boolean;
  };
};

export function UserProfileForm({
  actorId,
  hasAvatarChange = false,
  user,
  mutation,
  onDone,
  SupportStaffField,
}: {
  actorId: string;
  user: InternalUser;
  hasAvatarChange?: boolean;
  mutation: ReturnType<typeof useUpdateAccountProfile>;
  onDone: () => void;
  SupportStaffField?: ComponentType<SupportStaffFieldProps>;
}) {
  const t = useTranslations("users");
  const form = useForm({
    resolver: zodResolver(getProfileFormSchema(Boolean(user.lastName))),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      birthDate: user.birthDate ?? "",
      phoneNumber: user.phoneNumber ?? "",
      address: user.address ?? "",
      supportStaffId: user.supportStaffId ?? "",
    },
  });
  const { errors, dirtyFields, isDirty } = form.formState;

  const submit = form.handleSubmit((values) => {
    const changes: UserProfileUpdate = {};

    for (const field of [
      "firstName",
      "lastName",
      "birthDate",
      "phoneNumber",
      "address",
      "supportStaffId",
    ] as const) {
      if (dirtyFields[field]) {
        changes[field] = values[field];
      }
    }

    mutation.mutate(changes, {
      onSuccess: () => {
        toast.add({ type: "success", title: t("profileUpdated") });
        onDone();
      },
      onError: (error) =>
        toast.add({ type: "error", title: t(getUserErrorKey(error)) }),
    });
  });

  return (
    <form noValidate className="grid gap-4" onSubmit={submit}>
      <UserNameFields
        firstName={{
          registration: form.register("firstName"),
          invalid: !!errors.firstName,
        }}
        lastName={{
          registration: form.register("lastName"),
          invalid: !!errors.lastName,
        }}
        disabled={mutation.isPending}
        lastNameRequired={Boolean(user.lastName)}
      />
      <Controller
        control={form.control}
        name="birthDate"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid || undefined}>
            <FieldLabel htmlFor="profile-birth-date">
              {t("fields.birthDate")}
            </FieldLabel>
            <FormDatePicker
              {...field}
              id="profile-birth-date"
              label={t("fields.birthDate")}
              invalid={fieldState.invalid}
              disabled={mutation.isPending}
              max={parseISO(todayForBirthDate())}
            />
            {fieldState.invalid && (
              <FieldError id="profile-birth-date-error">
                {t("errors.birthDate")}
              </FieldError>
            )}
          </Field>
        )}
      />
      {(["phoneNumber", "address"] as const).map((name) => (
        <UserTextField
          key={name}
          name={name}
          field={{ registration: form.register(name), invalid: !!errors[name] }}
          disabled={mutation.isPending}
        />
      ))}
      {SupportStaffField && (
        <Controller
          control={form.control}
          name="supportStaffId"
          render={({ field, fieldState }) => (
            <SupportStaffField
              actorId={actorId}
              user={user}
              disabled={mutation.isPending}
              selection={{ ...field, invalid: fieldState.invalid }}
            />
          )}
        />
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          disabled={mutation.isPending}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={mutation.isPending || (!isDirty && !hasAvatarChange)}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

export function UserRoleForm({
  actorId,
  currentRole,
  pending,
  onSubmit,
  onCancel,
}: {
  actorId: string;
  currentRole?: string;
  pending: boolean;
  onSubmit: (roleId: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("users");
  const roles = useInternalRoleOptions(actorId);
  const form = useForm({
    resolver: zodResolver(UserRoleFormSchema),
    defaultValues: { roleId: currentRole ?? "" },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit(({ roleId }) => {
        if (
          roles.options.some(({ value }) => value === roleId) &&
          roleId !== currentRole
        ) {
          onSubmit(roleId);
        }
      })}
    >
      <Controller
        name="roleId"
        control={form.control}
        render={({ field, fieldState }) => (
          <UserRoleField
            field={field}
            invalid={fieldState.invalid}
            roles={roles}
            disabled={pending}
          />
        )}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={pending}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={
            pending ||
            roles.options.length === 0 ||
            (!!currentRole && !form.formState.isDirty)
          }
        >
          {t("changeRole")}
        </Button>
      </div>
    </form>
  );
}
