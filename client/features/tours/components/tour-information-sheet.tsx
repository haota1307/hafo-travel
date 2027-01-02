"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { useDiscardDialog } from "@/components/shared/use-discard-dialog";
import { IntegerInput } from "@/components/shared/integer-input";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import {
  SheetDraft,
  DashboardEditFooter,
  DashboardSheet,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { HttpError } from "@/lib/http";
import {
  useCreateTour,
  useTour,
  useWriteTour,
  type TourReader,
} from "../tours.queries";
import {
  blankTourPage,
  CreateTourSchema,
  syncTourTitle,
  type CreateTourInput,
  type TourDetail,
  type TourLocale,
  type TourSummary,
} from "../tours.schema";
import { TourVersionBadge } from "./tour-columns";
import { TourDestinationField } from "./tour-destination-field";
import { TourAgeFields, useTourAgeDraft } from "./tour-guest-age-rules";
import { TourLanguageSwitch } from "./tour-language-switch";

function TourInformationFields({
  reader,
  permissions,
  language,
  pending,
  form,
}: {
  reader: TourReader;
  permissions: string[];
  language: TourLocale;
  pending: boolean;
  form: UseFormReturn<CreateTourInput>;
}) {
  const t = useTranslations("tourManagement");
  const {
    control,
    formState: { errors },
    getValues,
    register,
    setValue,
  } = form;
  const fields = [
    "title",
    "destinationIds",
    "locationLabel",
    "durationDays",
    "durationNights",
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-4">
      {fields.map((name) => {
        const id = `tour-${name}`;
        const invalid = Boolean(errors[name]);

        if (name === "destinationIds") {
          return (
            <div className="col-span-2" key={name}>
              <Controller
                name={name}
                control={control}
                render={({ field }) => (
                  <TourDestinationField
                    reader={reader}
                    permissions={permissions}
                    language={language}
                    required
                    disabled={pending}
                    invalid={invalid}
                    value={field.value}
                    onChange={(ids, label, previousLabel) => {
                      const current = getValues("locationLabel");

                      field.onChange(ids);

                      if (!current.trim() || current === previousLabel) {
                        setValue(
                          "locationLabel",
                          label.length <= 256 ? label : "",
                          {
                            shouldValidate: true,
                            shouldDirty: true,
                          },
                        );
                      }
                    }}
                  />
                )}
              />
            </div>
          );
        }

        const numeric = name === "durationDays" || name === "durationNights";
        const inputProps = {
          id,
          required: name !== "durationNights",
          disabled: pending,
          "aria-invalid": invalid,
          "aria-describedby": invalid ? `${id}-error` : undefined,
        };

        return (
          <Field
            key={name}
            data-invalid={invalid}
            className={numeric ? "min-w-0" : "col-span-2"}
          >
            <FieldLabel htmlFor={id}>
              {t(name === "locationLabel" ? "displayLocation" : name)}
              {inputProps.required && (
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              )}
            </FieldLabel>
            {numeric ? (
              <Controller
                name={name}
                control={control}
                render={({ field: { onChange, ...field } }) => (
                  <IntegerInput
                    {...inputProps}
                    {...field}
                    onValueChange={(value) =>
                      onChange(
                        name === "durationDays" ? (value ?? Number.NaN) : value,
                      )
                    }
                  />
                )}
              />
            ) : (
              <Input {...inputProps} {...register(name)} maxLength={256} />
            )}
            {invalid && (
              <FieldError id={`${id}-error`}>
                {t(numeric ? "fieldInvalid" : "required")}
              </FieldError>
            )}
          </Field>
        );
      })}
    </div>
  );
}

export function CreateTourSheet({
  reader,
  permissions,
  onClose,
}: {
  reader: TourReader;
  permissions: string[];
  onClose: () => void;
}) {
  const t = useTranslations("tourManagement");
  const ages = useTourAgeDraft(reader, true);
  const create = useCreateTour(reader);
  const form = useForm<CreateTourInput>({
    resolver: zodResolver(CreateTourSchema),
    defaultValues: {
      title: "",
      locationLabel: "",
      destinationIds: [],
      durationDays: Number.NaN,
    },
  });

  function discard() {
    create.discardKey();
    onClose();
  }

  return (
    <DashboardSheet pending={create.isPending} onClose={discard}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle>{t("create")}</SheetTitle>
        <SheetDescription>{t("createDescription")}</SheetDescription>
      </SheetHeader>
      <form
        noValidate
        className="flex grow flex-col gap-4 px-5"
        onSubmit={form.handleSubmit((values) => {
          if (!ages.input) {
            return;
          }

          create.mutate(
            { ...values, ...ages.input },
            {
              onSuccess: () => {
                toast.add({ type: "success", title: t("draftSaved") });
                onClose();
              },
              onError: (error) =>
                toast.add({
                  type: "error",
                  title: t(
                    isCreateInProgress(error)
                      ? "createPending"
                      : "createFailed",
                  ),
                }),
            },
          );
        })}
      >
        <SheetDraft dirty={form.formState.isDirty || ages.dirty} />
        <TourInformationFields
          reader={reader}
          permissions={permissions}
          language="vi"
          form={form}
          pending={create.isPending}
        />
        <TourAgeFields
          reader={reader}
          permissions={permissions}
          ages={ages}
          pending={create.isPending}
          editable
          submitted={form.formState.submitCount > 0}
        />
        <DashboardSheetFooter onClose={discard} pending={create.isPending}>
          <Button type="submit" disabled={create.isPending || !ages.ready}>
            {t("create")}
          </Button>
        </DashboardSheetFooter>
      </form>
    </DashboardSheet>
  );
}

type EditTourSheetProps = {
  reader: TourReader;
  permissions: string[];
  tour: TourSummary;
  initialLanguage: TourLocale;
  onClose: () => void;
  onDelete?: () => void;
};

export function EditTourSheet({
  reader,
  permissions,
  tour,
  initialLanguage,
  onClose,
  onDelete,
}: EditTourSheetProps) {
  const t = useTranslations("tourManagement");
  const common = useTranslations("dashboardCommon");
  const [language, setLanguage] = useState(initialLanguage);
  const detail = useTour(reader, tour.id, language, true);
  const write = useWriteTour(reader, tour.id);
  const [revision, setRevision] = useState(0);
  const conflict =
    write.error instanceof HttpError && write.error.status === 409;

  async function loadLatest() {
    const result = await detail.refetch();

    if (result.isSuccess) {
      write.reset();
      setRevision((current) => current + 1);
    } else {
      toast.add({ type: "error", title: t("loadFailed") });
    }
  }

  function save(base: TourDetail, values: CreateTourInput) {
    const page =
      base.page ??
      blankTourPage(base.tour.durationDays, base.tour.durationNights);

    write.mutate(
      {
        locale: base.locale,
        version: base.version,
        page: syncTourTitle(page, { ...page, ...values }),
        publish: false,
      },
      {
        onSuccess: () => {
          toast.add({ type: "success", title: t("draftSaved") });
          onClose();
        },
        onError: (error) => {
          if (error instanceof HttpError && error.status === 409) {
            return;
          }

          toast.add({
            type: "error",
            title: t(
              error instanceof HttpError && error.status === 413
                ? "pageTooLarge"
                : "saveFailed",
            ),
          });
        },
      },
    );
  }

  return (
    <DashboardSheet pending={write.isPending} onClose={onClose}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle>{t("editInformation")}</SheetTitle>
        <SheetDescription>{t("editDescription")}</SheetDescription>
      </SheetHeader>
      {detail.data ? (
        <EditTourForm
          key={`${language}-${revision}`}
          reader={reader}
          permissions={permissions}
          detail={detail.data}
          pending={write.isPending}
          onLanguageChange={(next) => {
            write.reset();
            setLanguage(next);
          }}
          onSave={save}
          onClose={onClose}
          onDelete={onDelete}
          onReload={conflict ? loadLatest : undefined}
          reloading={detail.isFetching}
        />
      ) : detail.isError ? (
        <PageError
          status={
            detail.error instanceof HttpError ? detail.error.status : undefined
          }
          onRetry={() => detail.refetch()}
          retrying={detail.isFetching}
        />
      ) : (
        <p role="status" className="px-5 text-sm text-muted-foreground">
          {common("loading")}
        </p>
      )}
    </DashboardSheet>
  );
}

function EditTourForm({
  reader,
  permissions,
  detail,
  pending,
  onLanguageChange,
  onSave,
  onClose,
  onDelete,
  onReload,
  reloading,
}: Pick<
  EditTourSheetProps,
  "reader" | "permissions" | "onClose" | "onDelete"
> & {
  detail: TourDetail;
  pending: boolean;
  onLanguageChange: (language: TourLocale) => void;
  onSave: (base: TourDetail, values: CreateTourInput) => void;
  onReload?: () => void;
  reloading: boolean;
}) {
  const t = useTranslations("tourManagement");
  const { request, dialog } = useDiscardDialog();
  const [base] = useState(detail);
  const { page, locale, tour } = base;
  const form = useForm<CreateTourInput>({
    resolver: zodResolver(CreateTourSchema),
    defaultValues: {
      title: page?.title ?? "",
      destinationIds: page?.destinationIds ?? [],
      locationLabel: page?.locationLabel ?? "",
      durationDays: page?.durationDays ?? tour.durationDays ?? Number.NaN,
      durationNights: page ? page.durationNights : tour.durationNights,
    },
  });
  const { isDirty } = form.formState;

  return (
    <form
      noValidate
      className="flex grow flex-col gap-4 px-5"
      onSubmit={form.handleSubmit((values) => {
        if (isDirty && !pending && !onReload) {
          onSave(base, values);
        }
      })}
    >
      <SheetDraft dirty={form.formState.isDirty} />
      {dialog}
      <div className="flex flex-wrap items-center gap-2">
        <TourLanguageSwitch
          locale={locale}
          disabled={pending}
          onChange={(next) => {
            if (next === locale) {
              return;
            }

            if (isDirty) {
              request(() => onLanguageChange(next));
            } else {
              onLanguageChange(next);
            }
          }}
        />
        <TourVersionBadge
          state={tour.locales.find((item) => item.locale === locale)}
        />
      </div>
      <TourInformationFields
        reader={reader}
        permissions={permissions}
        language={locale}
        form={form}
        pending={pending}
      />
      {onReload && (
        <div
          role="alert"
          className="grid justify-items-start gap-2 text-sm text-destructive"
        >
          {t("conflict")}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={reloading}
            onClick={() => request(onReload)}
          >
            {t("loadLatest")}
          </Button>
        </div>
      )}
      <DashboardEditFooter
        onCancel={onClose}
        pending={pending}
        disabled={!isDirty || Boolean(onReload)}
        start={
          onDelete && (
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={onDelete}
            >
              {t("delete")}
            </Button>
          )
        }
      />
    </form>
  );
}
