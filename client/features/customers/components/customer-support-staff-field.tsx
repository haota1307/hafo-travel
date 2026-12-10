"use client";

import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import type { SupportStaffFieldProps } from "@/features/users/components/user-forms";
import { getUserName } from "@/features/users/users-ui";

import { useGetCustomerSupportStaff } from "../customers.queries";

export function CustomerSupportStaffField({
  actorId,
  user,
  disabled,
  selection,
}: SupportStaffFieldProps) {
  const t = useTranslations("customers");
  const users = useTranslations("users");
  const locale = useLocale();
  const staff = useGetCustomerSupportStaff(actorId);
  const available = (staff.data ?? [])
    .map((member) => ({
      value: member.userId,
      label: getUserName(member, locale),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, locale));
  const options = [
    { value: "", label: t("unassignedSupportStaff") },
    ...available,
  ];

  if (
    user.supportStaffId &&
    !available.some(({ value }) => value === user.supportStaffId)
  ) {
    options.push({
      value: user.supportStaffId,
      label: user.supportStaff
        ? getUserName(user.supportStaff, locale)
        : t("unavailableSupportStaff"),
    });
  }

  return (
    <div className="grid gap-1.5">
      <FormCombobox
        name="supportStaffId"
        label={users("fields.supportStaff")}
        options={options}
        selection={selection}
        disabled={disabled || staff.isPending}
      />
      {staff.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loadingSupportStaff")}
        </p>
      )}
      {staff.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {t("supportStaffLoadError")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || staff.isFetching}
            onClick={() => staff.refetch()}
          >
            {users("retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
