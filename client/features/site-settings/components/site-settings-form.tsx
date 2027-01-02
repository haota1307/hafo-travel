"use client";

import { IntegerInput } from "@/components/shared/integer-input";
import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { Bot, Palette, Phone, Search, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type UseFormRegisterReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { MediaConfirmationError } from "@/features/media/media.api";
import { useUploadMedia } from "@/features/media/media.queries";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRouter } from "@/i18n/navigation";
import { getApiErrorCode } from "@/lib/api-error";
import { useUpdateSiteSettings } from "../site-settings.queries";
import {
  assistantDefaults,
  SiteSettingsFormSchema,
  SiteSettingsValuesSchema,
  type SiteSettings,
  type SiteSettingsImageField,
  type SiteSettingsValues,
} from "../site-settings.schema";
import {
  getSiteSettingsImageError,
  getSiteSettingsSaveError,
} from "../site-settings-ui";
import { SiteSettingsImage } from "./site-settings-images";

type SettingsField = {
  name: keyof SiteSettingsValues;
  type?: "tel" | "email" | "url" | "textarea";
  autoComplete?: string;
  required?: boolean;
};

const sections: {
  key: "branding" | "contact" | "seo" | "assistant";
  icon: LucideIcon;
  fields: SettingsField[];
}[] = [
  {
    key: "branding",
    icon: Palette,
    fields: [
      { name: "name", required: true, autoComplete: "organization" },
      { name: "taglineVi" },
      { name: "taglineEn" },
    ],
  },
  {
    key: "contact",
    icon: Phone,
    fields: [
      { name: "phone", type: "tel", autoComplete: "tel" },
      { name: "email", type: "email", autoComplete: "email" },
      { name: "address", type: "textarea", autoComplete: "street-address" },
      { name: "mapUrl", type: "url" },
      { name: "zaloUrl", type: "url" },
      { name: "facebookUrl", type: "url" },
    ],
  },
  {
    key: "seo",
    icon: Search,
    fields: [
      { name: "titleVi" },
      { name: "titleEn" },
      { name: "descriptionVi", type: "textarea" },
      { name: "descriptionEn", type: "textarea" },
    ],
  },
  { key: "assistant", icon: Bot, fields: [] },
];

function SiteSettingsField({
  field,
  registration,
  error,
  readOnly,
}: {
  field: SettingsField;
  registration: UseFormRegisterReturn;
  error?: string;
  readOnly: boolean;
}) {
  const t = useTranslations("siteSettings");
  const id = useId();
  const inputProps = {
    id,
    readOnly,
    required: field.required,
    autoComplete: field.autoComplete,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-error` : undefined,
    ...registration,
  };

  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>
        <span>
          {t(`fields.${field.name}`)}
          {field.required && (
            <span aria-hidden="true" className="ms-1 text-destructive">
              *
            </span>
          )}
        </span>
      </FieldLabel>
      {field.type === "textarea" ? (
        <Textarea {...inputProps} />
      ) : (
        <Input type={field.type ?? "text"} {...inputProps} />
      )}
      {error && (
        <FieldError id={`${id}-error`}>{t(`errors.${error}`)}</FieldError>
      )}
    </Field>
  );
}

function clearPrototypeDraft(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    return;
  }
}

export type SiteSettingsEditorProps = {
  actorId: string;
  permissions: string[];
  defaultValues: SiteSettingsValues;
};

export function SiteSettingsForm({
  actorId,
  permissions,
  defaultValues,
  settings,
  activeSection,
  onSectionChange,
  onReload,
  reloading,
}: SiteSettingsEditorProps & {
  settings: SiteSettings | null;
  activeSection: string;
  onSectionChange: (section: string) => void;
  onReload: () => void;
  reloading: boolean;
}) {
  const t = useTranslations("siteSettings");
  const isMobile = useIsMobile();
  const router = useRouter();
  const [uploadingField, setUploadingField] =
    useState<SiteSettingsImageField | null>(null);
  const [failedUpload, setFailedUpload] = useState<{
    field: SiteSettingsImageField;
    mediaId: string;
  } | null>(null);
  const access = usePagePermissions("site-settings", permissions);
  const canEdit = access.can("site-settings.update");
  const canUpload = access.canEdit;
  const update = useUpdateSiteSettings(settings?.version ?? 0);
  const upload = useUploadMedia();
  const hasConflict = getApiErrorCode(update.error) === "SITE_SETTINGS_CHANGED";
  const draftKey = `site-settings-draft:${actorId}`;
  const form = useForm({
    resolver: zodResolver(SiteSettingsFormSchema),
    defaultValues: {
      ...(settings?.values ?? defaultValues),
      assistant: settings?.assistant ?? assistantDefaults,
      logo: settings?.logo ?? null,
      favicon: settings?.favicon ?? null,
      sharingImage: settings?.sharingImage ?? null,
    },
  });
  const { reset } = form;
  const { errors, isDirty, isSubmitting } = form.formState;
  const { leave, dialog } = useDiscardChanges(isDirty);
  const [siteName, logo, favicon, sharingImage] = useWatch({
    control: form.control,
    name: ["name", "logo", "favicon", "sharingImage"] as const,
  });
  const images = { logo, favicon, sharingImage };
  const busy = isSubmitting || !!uploadingField || reloading;

  useEffect(() => {
    if (settings || !canEdit) {
      return;
    }

    try {
      const stored = window.sessionStorage.getItem(draftKey);

      if (stored) {
        const draft = SiteSettingsValuesSchema.safeParse(JSON.parse(stored));

        if (draft.success) {
          reset(
            {
              ...draft.data,
              assistant: assistantDefaults,
              logo: null,
              favicon: null,
              sharingImage: null,
            },
            { keepDefaultValues: true },
          );
        }
      }
    } catch {
      return;
    }
  }, [canEdit, draftKey, reset, settings]);

  async function uploadImage(
    field: SiteSettingsImageField,
    source: File | string,
  ) {
    if (!canUpload || busy) {
      return;
    }
    if (typeof source !== "string") {
      const errorKey = getSiteSettingsImageError(field, source);

      if (errorKey) {
        toast.add({ type: "error", title: t(errorKey) });

        return;
      }
    }

    setFailedUpload(null);
    setUploadingField(field);

    try {
      const image = await upload.mutateAsync(source);
      form.setValue(field, image, { shouldDirty: true });
    } catch (error) {
      if (error instanceof MediaConfirmationError) {
        setFailedUpload({ field, mediaId: error.mediaId });
      }

      toast.add({
        type: "error",
        title: t(
          error instanceof MediaConfirmationError
            ? "images.confirmFailed"
            : "images.uploadFailed",
        ),
      });
    } finally {
      setUploadingField(null);
    }
  }

  function discard() {
    clearPrototypeDraft(draftKey);
    setFailedUpload(null);
    reset();
  }

  const save = form.handleSubmit(
    async (values) => {
      if (!canEdit || uploadingField || reloading || hasConflict || !isDirty) {
        return;
      }

      try {
        await update.mutateAsync(values);
        clearPrototypeDraft(draftKey);
        router.refresh();
        toast.add({ type: "success", title: t("saved") });
      } catch (error) {
        toast.add({ type: "error", title: t(getSiteSettingsSaveError(error)) });
      }
    },
    (fieldErrors) => {
      const section = sections.find(({ fields }) =>
        fields.some(({ name }) => fieldErrors[name]),
      );

      if (fieldErrors.assistant && !section) {
        onSectionChange("assistant");
      }
      if (section) {
        onSectionChange(section.key);
      }
    },
  );

  function imageField(name: SiteSettingsImageField) {
    return (
      <SiteSettingsImage
        name={name}
        siteName={siteName.trim() || defaultValues.name}
        image={images[name]}
        canUpload={canUpload}
        canRemove={canEdit}
        disabled={busy || hasConflict}
        uploading={uploadingField === name}
        onSelect={(file) => void uploadImage(name, file)}
        onRemove={() => form.setValue(name, null, { shouldDirty: true })}
        onRetry={
          failedUpload?.field === name
            ? () => void uploadImage(name, failedUpload.mediaId)
            : undefined
        }
      />
    );
  }

  return (
    <form noValidate onSubmit={save}>
      {dialog}
      <Tabs
        value={activeSection}
        onValueChange={(value) => onSectionChange(String(value))}
        orientation={isMobile ? "horizontal" : "vertical"}
        className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-[9.5rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12"
      >
        <TabsList
          aria-label={t("sectionsLabel")}
          className="w-full justify-start gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto md:sticky md:top-20 md:self-start"
        >
          {sections.map(({ key, icon: Icon }) => (
            <TabsTrigger
              key={key}
              value={key}
              className="min-h-9 min-w-0 gap-2 border-transparent px-2 text-center text-xs font-medium whitespace-normal hover:bg-muted/60 group-data-[variant=default]/tabs-list:data-active:shadow-none data-active:bg-muted md:w-full md:justify-start md:px-3 md:text-left md:text-sm dark:data-active:border-transparent dark:data-active:bg-muted"
            >
              <Icon aria-hidden="true" className="hidden min-[360px]:block" />
              {t(`sections.${key}.title`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="min-w-0">
          {sections.map(({ key, fields }) => (
            <TabsContent key={key} value={key} keepMounted className="min-w-0">
              <h2 className="text-lg font-semibold">
                {t(`sections.${key}.title`)}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t(`sections.${key}.description`)}
              </p>
              <Separator className="my-4" />
              <FieldGroup className="max-w-xl gap-5">
                {fields.map((field) => (
                  <SiteSettingsField
                    key={field.name}
                    field={field}
                    registration={form.register(field.name)}
                    error={errors[field.name]?.message}
                    readOnly={!canEdit || isSubmitting || hasConflict}
                  />
                ))}
                {key === "branding" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {imageField("logo")}
                    {imageField("favicon")}
                  </div>
                )}
                {key === "seo" && imageField("sharingImage")}
                {key === "assistant" &&
                  (["guest", "user"] as const).map((group) => (
                    <fieldset key={group} className="grid gap-4 sm:grid-cols-2">
                      <legend className="mb-3 text-sm font-medium">
                        {t(`assistant.${group}`)}
                      </legend>
                      {(
                        Object.keys(
                          assistantDefaults,
                        ) as (keyof typeof assistantDefaults)[]
                      )
                        .filter((name) => name.startsWith(group))
                        .map((name) => {
                          const id = "assistant-" + name;
                          const invalid = !!errors.assistant?.[name];
                          const inputProps = {
                            id,
                            "aria-invalid": invalid,
                            readOnly: !canEdit || isSubmitting || hasConflict,
                          };

                          return (
                            <Field
                              key={name}
                              data-invalid={invalid || undefined}
                            >
                              <FieldLabel htmlFor={id}>
                                {t(`assistant.${name}`)}
                              </FieldLabel>
                              <Controller
                                name={`assistant.${name}`}
                                control={form.control}
                                render={({ field: { onChange, ...field } }) => (
                                  <IntegerInput
                                    {...inputProps}
                                    {...field}
                                    onValueChange={(value) =>
                                      onChange(value ?? Number.NaN)
                                    }
                                  />
                                )}
                              />
                              {invalid && (
                                <FieldError>
                                  {t("assistant.invalidCount")}
                                </FieldError>
                              )}
                            </Field>
                          );
                        })}
                    </fieldset>
                  ))}
                {canEdit && (key === "branding" || key === "seo") && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      canUpload
                        ? key === "branding"
                          ? "images.brandRequirements"
                          : "images.requirements"
                        : "images.noPermission",
                    )}
                  </p>
                )}
              </FieldGroup>
            </TabsContent>
          ))}
          <div className="mt-6 max-w-xl space-y-2 border-t pt-4">
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={!isDirty || busy || hasConflict}
                >
                  {t(isSubmitting ? "saving" : "save")}
                </Button>
                {hasConflict ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => leave(onReload)}
                    disabled={busy}
                  >
                    {t("reload")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => leave(discard)}
                    disabled={(!isDirty && !failedUpload) || busy}
                  >
                    {t("discard")}
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
            )}
            {hasConflict && (
              <p role="status" className="text-sm text-muted-foreground">
                {t("changed")}
              </p>
            )}
          </div>
        </div>
      </Tabs>
    </form>
  );
}
