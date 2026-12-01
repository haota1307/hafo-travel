"use client";

import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { UseFormRegisterReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { accessibleDestinations } from "@/features/dashboard/sections";
import { useGetRoles } from "@/features/roles/roles.queries";
import { getRoleOptionLabel } from "@/features/roles/roles-ui";
import { todayForBirthDate } from "../users.schema";

const fieldOptions = {
  firstName: {
    type: "text",
    autoComplete: "given-name",
    maxLength: 100,
    error: "name",
    required: true,
  },
  lastName: {
    type: "text",
    autoComplete: "family-name",
    maxLength: 100,
    error: "name",
    required: true,
  },
  email: {
    type: "email",
    autoComplete: "email",
    maxLength: 254,
    error: "email",
    required: true,
  },
  birthDate: {
    type: "date",
    autoComplete: "bday",
    error: "birthDate",
    required: false,
    maxLength: undefined,
  },
  phoneNumber: {
    type: "tel",
    autoComplete: "tel",
    maxLength: 32,
    error: "phoneNumber",
    required: false,
  },
  address: {
    type: "text",
    autoComplete: "street-address",
    maxLength: 500,
    error: "address",
    required: false,
  },
} as const;

type TextField = { registration: UseFormRegisterReturn; invalid: boolean };

export function UserTextField({
  name,
  disabled,
  field,
  required = fieldOptions[name].required,
}: {
  name: keyof typeof fieldOptions;
  required?: boolean;
  disabled: boolean;
  field: TextField;
}) {
  const t = useTranslations("users");
  const id = useId();
  const options = fieldOptions[name];

  return (
    <Field data-invalid={field.invalid || undefined}>
      <FieldLabel htmlFor={id}>
        <span>
          {t(`fields.${name}`)}
          {required && (
            <span aria-hidden="true" className="ms-1 text-destructive">
              *
            </span>
          )}
        </span>
      </FieldLabel>
      <Input
        id={id}
        type={options.type}
        autoComplete={options.autoComplete}
        maxLength={options.maxLength}
        max={name === "birthDate" ? todayForBirthDate() : undefined}
        disabled={disabled}
        required={required}
        aria-invalid={field.invalid}
        aria-describedby={field.invalid ? id + "-error" : undefined}
        {...field.registration}
      />
      {field.invalid && (
        <FieldError id={id + "-error"}>
          {t(`errors.${options.error}`)}
        </FieldError>
      )}
    </Field>
  );
}

export function UserNameFields({
  firstName,
  lastName,
  lastNameRequired = true,
  disabled,
}: {
  firstName: TextField;
  lastName: TextField;
  lastNameRequired?: boolean;
  disabled: boolean;
}) {
  const locale = useLocale();
  const names =
    locale === "vi"
      ? (["lastName", "firstName"] as const)
      : (["firstName", "lastName"] as const);

  return names.map((name) => (
    <UserTextField
      key={name}
      name={name}
      field={name === "firstName" ? firstName : lastName}
      required={name === "firstName" || lastNameRequired}
      disabled={disabled}
    />
  ));
}

export function useInternalRoleOptions(actorId: string) {
  const locale = useLocale();
  const roles = useTranslations("roles");
  const query = useGetRoles(actorId);
  const options = query.isSuccess
    ? query.data
        .filter((role) => accessibleDestinations(role.permissions).length > 0)
        .map((role) => ({
          value: role.id,
          label: getRoleOptionLabel(role, roles, locale),
        }))
        .sort((left, right) => left.label.localeCompare(right.label, locale))
    : [];

  return {
    options,
    isLoading: query.isLoading,
    isError: query.isError,
    isSuccess: query.isSuccess,
    refetch: query.refetch,
  };
}

export function UserRoleField({
  field,
  invalid,
  roles,
  disabled,
}: {
  field: {
    name: string;
    value: string;
    onChange: (value: string) => void;
    onBlur: () => void;
  };
  invalid: boolean;
  roles: ReturnType<typeof useInternalRoleOptions>;
  disabled: boolean;
}) {
  const t = useTranslations("users");
  const errorId = useId();

  return (
    <Field data-invalid={invalid || undefined}>
      <FormCombobox
        name={field.name}
        label={t("fields.role")}
        options={roles.options}
        required
        disabled={disabled || roles.options.length === 0}
        selection={{
          value: field.value,
          onChange: field.onChange,
          onBlur: field.onBlur,
          invalid,
          describedBy: invalid ? errorId : undefined,
        }}
      />
      {invalid && <FieldError id={errorId}>{t("errors.role")}</FieldError>}
      {roles.isLoading && <p role="status">{t("loadingRoles")}</p>}
      {roles.isError && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status">{t("errors.rolesUnavailable")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => roles.refetch()}
          >
            {t("retry")}
          </Button>
        </div>
      )}
      {roles.isSuccess && roles.options.length === 0 && (
        <p role="status">{t("noRoles")}</p>
      )}
    </Field>
  );
}
