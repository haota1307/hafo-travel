"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DashboardEditFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import {
  DestinationFormSchema,
  type Destination,
  type DestinationForm,
} from "../destinations.schema";

export function DestinationStatus({ active }: { active: boolean }) {
  const t = useTranslations("catalogs");

  return (
    <StatusBadge tone={active ? "success" : "neutral"}>
      {t(active ? "active" : "inactive")}
    </StatusBadge>
  );
}

export function DestinationSheet({
  destination,
  editing,
  quickCreate = false,
  initialName = "",
  pending,
  onClose,
  onDelete,
  onEdit,
  onSave,
}: {
  destination?: Destination;
  editing: boolean;
  quickCreate?: boolean;
  initialName?: string;
  pending: boolean;
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: (editing: boolean) => void;
  onSave: (values: DestinationForm) => void;
}) {
  const locale = useLocale();
  const t = useTranslations("catalogs");
  const {
    register,
    handleSubmit,
    control,
    formState: { isDirty, errors },
  } = useForm<DestinationForm>({
    resolver: zodResolver(DestinationFormSchema),
    defaultValues: destination ?? {
      nameVi: locale === "vi" ? initialName : "",
      nameEn: locale === "en" ? initialName : "",
      description: "",
      active: true,
    },
  });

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
        description={t("tabs.destinations")}
        title={
          destination
            ? locale === "vi"
              ? destination.nameVi
              : destination.nameEn
            : t("add")
        }
        badge={destination && <DestinationStatus active={destination.active} />}
      />
      {destination && !editing ? (
        <>
          <DashboardSheetBody>
            <DetailList
              items={[
                { label: t("nameVi"), value: destination.nameVi },
                { label: t("nameEn"), value: destination.nameEn },
                { label: t("notes"), value: destination.description },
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

              void handleSubmit(onSave)(event);
            }}
          >
            <SheetDraft dirty={isDirty} />
            {(["nameVi", "nameEn"] as const).map((name) => (
              <Field key={name} data-invalid={!!errors[name]}>
                <FieldLabel htmlFor={name}>
                  {t(name)}
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                </FieldLabel>
                <Input
                  id={name}
                  required
                  maxLength={160}
                  aria-invalid={!!errors[name]}
                  {...register(name)}
                />
                {errors[name] && <FieldError>{t("required")}</FieldError>}
              </Field>
            ))}
            <Field>
              <FieldLabel htmlFor="destination-description">
                {t("notes")}
              </FieldLabel>
              <Textarea
                id="destination-description"
                maxLength={2000}
                {...register("description")}
              />
            </Field>
            {!quickCreate && (
              <Field orientation="horizontal">
                <Controller
                  control={control}
                  name="active"
                  render={({ field }) => (
                    <Switch
                      id="destination-active"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <FieldLabel htmlFor="destination-active">
                  {t("active")}
                </FieldLabel>
              </Field>
            )}
            {destination ? (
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
    </DashboardSheet>
  );
}
