"use client";

import { useState } from "react";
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
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DashboardEditFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { PublicImage } from "@/features/public-site/components/public-image";
import { TourImageField } from "@/features/tours/components/tour-editor-fields";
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
  canUpload,
  pending,
  onClose,
  onDelete,
  onEdit,
  onSave,
}: {
  destination?: Destination;
  editing: boolean;
  canUpload: boolean;
  pending: boolean;
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: (editing: boolean) => void;
  onSave: (values: DestinationForm) => void;
}) {
  const locale = useLocale();
  const t = useTranslations("catalogs");
  const [uploading, setUploading] = useState(false);
  const busy = uploading || pending;
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<DestinationForm>({
    resolver: zodResolver(DestinationFormSchema),
    defaultValues: destination ?? {
      nameVi: "",
      nameEn: "",
      description: "",
      active: true,
    },
  });
  const remove = onDelete && (
    <Button
      type="button"
      variant="destructive"
      disabled={busy}
      onClick={onDelete}
    >
      {t("delete")}
    </Button>
  );

  return (
    <DashboardSheet pending={busy} onClose={onClose}>
      <DashboardSheetHeader
        description={t("tab")}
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
            {destination.image && (
              <PublicImage
                src={destination.image}
                alt={t("image")}
                className="aspect-video w-full rounded-md object-cover"
              />
            )}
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
            onSubmit={handleSubmit(onSave)}
          >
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
            <Controller
              control={control}
              name="image"
              render={({ field }) => (
                <TourImageField
                  label={t("image")}
                  image={field.value}
                  onChange={field.onChange}
                  canUpload={canUpload}
                  onBusy={setUploading}
                />
              )}
            />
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
            {destination ? (
              <DashboardEditFooter
                pending={busy}
                start={remove}
                onCancel={() => onEdit?.(false)}
              />
            ) : (
              <DashboardSheetFooter pending={busy} onClose={onClose}>
                <Button disabled={busy} type="submit">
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
