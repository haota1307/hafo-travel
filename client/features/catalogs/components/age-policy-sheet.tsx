"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DashboardEditFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { getApiErrorCode } from "@/lib/api-error";
import {
  AgePolicyFormSchema,
  type AgePolicy,
  type AgePolicyForm,
} from "../age-policies.schema";

export function AgePolicyStatus({ active }: { active: boolean }) {
  const t = useTranslations("agePolicies");

  return (
    <StatusBadge tone={active ? "success" : "neutral"}>
      {t(active ? "active" : "inactive")}
    </StatusBadge>
  );
}

export function AgePolicySheet({
  policy,
  initialName = "",
  quickCreate = false,
  editing,
  pending,
  onClose,
  onDelete,
  onEdit,
  onSave,
}: {
  policy?: AgePolicy;
  initialName?: string;
  quickCreate?: boolean;
  editing: boolean;
  pending: boolean;
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: (editing: boolean) => void;
  onSave: (
    values: AgePolicyForm,
    confirmDuplicateAges: boolean,
  ) => Promise<void>;
}) {
  const { container } = useDashboardLayout();
  const t = useTranslations("agePolicies");
  const common = useTranslations("catalogs");
  const dashboard = useTranslations("dashboard");
  const [duplicate, setDuplicate] = useState<AgePolicyForm>();
  const {
    register,
    setError,
    handleSubmit,
    control,
    formState: { isDirty, errors },
  } = useForm<AgePolicyForm>({
    resolver: zodResolver(AgePolicyFormSchema),
    defaultValues: policy ?? {
      name: initialName,
      active: true,
    },
  });

  async function save(values: AgePolicyForm, confirmed = false) {
    try {
      await onSave(values, confirmed);
    } catch (error) {
      const code = getApiErrorCode(error);

      if (code === "AGE_POLICY_DUPLICATE_AGES") {
        setDuplicate(values);

        return;
      }

      setDuplicate(undefined);
      setError("root", {
        message: t(
          code === "AGE_POLICY_DEFAULT_REQUIRED"
            ? "defaultRequired"
            : code === "AGE_POLICY_NAME_TAKEN"
              ? "nameTaken"
              : "failed",
        ),
      });
    }
  }

  const remove = onDelete && (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={onDelete}
    >
      {t("delete")}
    </Button>
  );

  return (
    <DashboardSheet pending={pending} onClose={onClose}>
      <DashboardSheetHeader
        description={common("tabs.agePolicies")}
        title={policy?.name ?? t("add")}
        badge={
          policy && (
            <span className="inline-flex flex-wrap gap-1">
              <AgePolicyStatus active={policy.active} />
              {policy.isDefault && (
                <StatusBadge tone="info">{t("default")}</StatusBadge>
              )}
            </span>
          )
        }
      />
      {policy && !editing ? (
        <>
          <DashboardSheetBody>
            <DetailList
              items={[
                { label: t("name"), value: policy.name },
                { label: t("childMinAge"), value: policy.childMinAge },
                { label: t("adultMinAge"), value: policy.adultMinAge },
              ]}
            />
          </DashboardSheetBody>
          <DashboardSheetFooter start={remove} onClose={onClose}>
            {onEdit && (
              <Button onClick={() => onEdit(true)}>{t("edit")}</Button>
            )}
          </DashboardSheetFooter>
        </>
      ) : (
        <DashboardSheetBody>
          <form
            noValidate
            className="flex grow flex-col gap-4"
            onSubmit={(event) => {
              event.stopPropagation();

              void handleSubmit((values) => save(values))(event);
            }}
          >
            <SheetDraft dirty={isDirty} />
            {(["name", "childMinAge", "adultMinAge"] as const).map((name) => (
              <Field key={name} data-invalid={!!errors[name]}>
                <FieldLabel htmlFor={`policy-${name}`}>
                  {t(name)}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
                {name === "name" ? (
                  <Input
                    id={`policy-${name}`}
                    required
                    maxLength={160}
                    aria-invalid={!!errors[name]}
                    {...register(name)}
                  />
                ) : (
                  <Controller
                    control={control}
                    name={name}
                    render={({ field: { onChange, ...field } }) => (
                      <IntegerInput
                        {...field}
                        id={`policy-${name}`}
                        required
                        aria-invalid={!!errors[name]}
                        onValueChange={onChange}
                      />
                    )}
                  />
                )}
                {errors[name] && (
                  <FieldError>
                    {t(name === "name" ? "required" : "invalidAges")}
                  </FieldError>
                )}
              </Field>
            ))}
            {!quickCreate && (
              <Field orientation="horizontal">
                <Controller
                  control={control}
                  name="active"
                  render={({ field }) => (
                    <Switch
                      id="policy-active"
                      checked={field.value}
                      disabled={policy?.isDefault}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <FieldLabel htmlFor="policy-active">{t("active")}</FieldLabel>
              </Field>
            )}
            {policy?.isDefault && (
              <p className="text-sm text-muted-foreground">
                {t("defaultRequired")}
              </p>
            )}
            {errors.root?.message && (
              <FieldError>{errors.root.message}</FieldError>
            )}
            {policy ? (
              <DashboardEditFooter
                pending={pending}
                start={remove}
                onCancel={onEdit ? () => onEdit(false) : onClose}
              />
            ) : (
              <DashboardSheetFooter pending={pending} onClose={onClose}>
                <Button disabled={pending} type="submit">
                  {t("add")}
                </Button>
              </DashboardSheetFooter>
            )}
          </form>
        </DashboardSheetBody>
      )}
      {duplicate && (
        <ConfirmDialog
          portalContainer={container}
          title={t("duplicate")}
          description={t("duplicateDescription", {
            child: duplicate.childMinAge,
            adult: duplicate.adultMinAge,
          })}
          cancelLabel={dashboard("cancelEdit")}
          confirmLabel={t("continue")}
          pending={pending}
          onCancel={() => setDuplicate(undefined)}
          onConfirm={() => void save(duplicate, true)}
        />
      )}
    </DashboardSheet>
  );
}
