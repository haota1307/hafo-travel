"use client";

import {
  SheetDraft,
  DashboardEditFooter,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import type { ComponentType } from "react";
import {
  Controller,
  useForm,
  type UseFormRegister,
  type FieldErrors,
} from "react-hook-form";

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
  type InviteUserForm as InviteUserFormValues,
  UserProfileFormSchema,
  type UserProfileUpdate,
  UserRoleFormSchema,
  type InternalUser,
  type UserInvitationResult,
} from "../users.schema";
import {
  UserRoleField,
  UserTextField,
  useInternalRoleOptions,
} from "./user-fields";

export function showInvitationResult(
  { invitationDelivery }: UserInvitationResult,
  t: UserLabels,
) {
  switch (invitationDelivery) {
    case "pending":
      toast.add({ type: "success", title: t("invitationQueued") });
      break;
    case "sent":
      toast.add({ type: "success", title: t("invitationSent") });
      break;
    case "failed":
      toast.add({ type: "warning", title: t("invitationFailed") });
      break;
  }
}

export function invitationCallbacks(t: UserLabels, onDone: () => void) {
  return {
    onSuccess(result: UserInvitationResult) {
      showInvitationResult(result, t);
      onDone();
    },

    onError(error: unknown) {
      const key =
        error instanceof HttpError && error.status === 409
          ? "errors.emailUsed"
          : getUserErrorKey(error);

      toast.add({ type: "error", title: t(key) });
    },
  };
}

type InvitationFieldsValues = Pick<InviteUserFormValues, "fullName" | "email">;

export function InvitationFields({
  register,
  errors,
  disabled,
}: {
  register: UseFormRegister<InvitationFieldsValues>;
  errors: FieldErrors<InvitationFieldsValues>;
  disabled: boolean;
}) {
  return (
    <>
      {(["fullName", "email"] as const).map((name) => (
        <UserTextField
          key={name}
          name={name}
          field={{ registration: register(name), invalid: !!errors[name] }}
          disabled={disabled}
        />
      ))}
    </>
  );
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
    defaultValues: { fullName: "", email: "", roleId: "" },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    mutation.mutate({ form: values, locale }, invitationCallbacks(t, onDone));
  });

  return (
    <form
      noValidate
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={submit}
    >
      <SheetDraft dirty={form.formState.isDirty} />
      <InvitationFields
        register={form.register}
        errors={errors}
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
      <DashboardSheetFooter onClose={onCancel} pending={mutation.isPending}>
        <Button
          type="submit"
          disabled={mutation.isPending || roles.options.length === 0}
        >
          {t("sendInvitation")}
        </Button>
      </DashboardSheetFooter>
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
  footerStart,
  hasAvatarChange = false,
  user,
  mutation,
  onDone,
  SupportStaffField,
}: {
  actorId: string;
  user: InternalUser;
  footerStart?: React.ReactNode;
  hasAvatarChange?: boolean;
  mutation: ReturnType<typeof useUpdateAccountProfile>;
  onDone: () => void;
  SupportStaffField?: ComponentType<SupportStaffFieldProps>;
}) {
  const t = useTranslations("users");
  const form = useForm({
    resolver: zodResolver(UserProfileFormSchema),
    defaultValues: {
      fullName: user.fullName,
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
      "fullName",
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
    <form
      noValidate
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={submit}
    >
      <SheetDraft dirty={isDirty || hasAvatarChange} />
      <UserTextField
        name="fullName"
        field={{
          registration: form.register("fullName"),
          invalid: !!errors.fullName,
        }}
        disabled={mutation.isPending}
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
      <DashboardEditFooter
        start={footerStart}
        onCancel={onDone}
        pending={mutation.isPending}
        disabled={!isDirty && !hasAvatarChange}
      />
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
  const roles = useInternalRoleOptions(actorId);
  const form = useForm({
    resolver: zodResolver(UserRoleFormSchema),
    defaultValues: { roleId: currentRole ?? "" },
  });

  return (
    <form
      noValidate
      className="flex grow shrink-0 flex-col gap-4"
      onSubmit={form.handleSubmit(({ roleId }) => {
        if (
          roles.options.some(({ value }) => value === roleId) &&
          roleId !== currentRole
        ) {
          onSubmit(roleId);
        }
      })}
    >
      <SheetDraft dirty={form.formState.isDirty} />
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
      <DashboardEditFooter
        onCancel={onCancel}
        pending={pending}
        disabled={
          roles.options.length === 0 ||
          (!!currentRole && !form.formState.isDirty)
        }
      />
    </form>
  );
}
