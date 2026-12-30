"use client";

import { useId } from "react";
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
import { getApiErrorCode } from "@/lib/api-error";
import {
  MeetingPointFormSchema,
  type MeetingPoint,
  type MeetingPointForm,
} from "../meeting-points.schema";

const fields = [
  { name: "nameVi", required: true, maxLength: 160 },
  { name: "nameEn", required: false, maxLength: 160 },
  { name: "address", required: true, maxLength: 300 },
  { name: "mapsUrl", required: false, maxLength: 1000 },
  { name: "directionsVi", required: true, maxLength: 1000 },
  { name: "directionsEn", required: false, maxLength: 1000 },
] as const;

export function MeetingPointStatus({ active }: { active: boolean }) {
  const t = useTranslations("catalogs");

  return (
    <StatusBadge tone={active ? "success" : "neutral"}>
      {t(active ? "active" : "inactive")}
    </StatusBadge>
  );
}

export function MeetingPointSheet({
  point,
  editing,
  quickCreate = false,
  pending,
  onClose,
  onDelete,
  onEdit,
  onSave,
}: {
  point?: MeetingPoint;
  editing: boolean;
  quickCreate?: boolean;
  pending: boolean;
  onClose: () => void;
  onDelete?: () => void;
  onEdit?: (editing: boolean) => void;
  onSave: (values: MeetingPointForm) => Promise<void>;
}) {
  const locale = useLocale();
  const t = useTranslations("catalogs");
  const label = useTranslations("meetingPoints");
  const id = useId();
  const {
    register,
    setError,
    handleSubmit,
    control,
    formState: { isDirty, errors },
  } = useForm<MeetingPointForm>({
    resolver: zodResolver(MeetingPointFormSchema),
    defaultValues: point ?? {
      nameVi: "",
      nameEn: "",
      address: "",
      mapsUrl: "",
      directionsVi: "",
      directionsEn: "",
      active: true,
    },
  });

  function fieldLabel(name: (typeof fields)[number]["name"]) {
    return name === "nameVi" || name === "nameEn" ? t(name) : label(name);
  }

  async function save(values: MeetingPointForm) {
    try {
      await onSave(values);
    } catch (error) {
      const code = getApiErrorCode(error);

      setError("root", {
        message:
          code === "MEETING_POINT_DUPLICATE"
            ? label("duplicate")
            : code === "INVALID_MEETING_POINT_MAPS_URL"
              ? label("invalidMaps")
              : t("failed"),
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
      {label("delete")}
    </Button>
  );

  return (
    <DashboardSheet pending={pending} onClose={onClose}>
      <DashboardSheetHeader
        description={t("tabs.meetingPoints")}
        title={
          point
            ? locale === "vi" || !point.nameEn
              ? point.nameVi
              : point.nameEn
            : label("add")
        }
        badge={point && <MeetingPointStatus active={point.active} />}
      />
      {point && !editing ? (
        <>
          <DashboardSheetBody>
            <DetailList
              items={fields.map(({ name }) => ({
                label: fieldLabel(name),
                value:
                  name === "mapsUrl" && point.mapsUrl ? (
                    <a
                      className="text-primary hover:underline"
                      href={point.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {point.mapsUrl}
                    </a>
                  ) : (
                    point[name]
                  ),
              }))}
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

              void handleSubmit(save)(event);
            }}
          >
            <SheetDraft dirty={isDirty} />
            {fields.map(({ name, required, maxLength }) => {
              const fieldId = id + "-" + name;
              const props = {
                id: fieldId,
                required,
                maxLength,
                "aria-invalid": Boolean(errors[name]),
                ...register(name),
              };

              return (
                <Field key={name} data-invalid={!!errors[name]}>
                  <FieldLabel htmlFor={fieldId}>
                    {fieldLabel(name)}
                    {required && (
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    )}
                  </FieldLabel>
                  {name === "directionsVi" || name === "directionsEn" ? (
                    <Textarea {...props} />
                  ) : (
                    <Input
                      type={name === "mapsUrl" ? "url" : "text"}
                      {...props}
                    />
                  )}
                  {errors[name] && (
                    <FieldError>
                      {label(name === "mapsUrl" ? "invalidMaps" : "required")}
                    </FieldError>
                  )}
                </Field>
              );
            })}
            {!quickCreate && (
              <Field orientation="horizontal">
                <Controller
                  control={control}
                  name="active"
                  render={({ field }) => (
                    <Switch
                      id={id + "-active"}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <FieldLabel htmlFor={id + "-active"}>{t("active")}</FieldLabel>
              </Field>
            )}
            {errors.root && <FieldError>{errors.root.message}</FieldError>}
            {point ? (
              <DashboardEditFooter
                pending={pending}
                start={remove}
                onCancel={onEdit ? () => onEdit(false) : onClose}
              />
            ) : (
              <DashboardSheetFooter pending={pending} onClose={onClose}>
                <Button disabled={pending} type="submit">
                  {label("add")}
                </Button>
              </DashboardSheetFooter>
            )}
          </form>
        </DashboardSheetBody>
      )}
    </DashboardSheet>
  );
}
