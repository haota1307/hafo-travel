"use client";

import { Palette, Phone, Search, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeading } from "@/components/shared/page-heading";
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
import { useIsMobile } from "@/hooks/use-mobile";
import {
  SiteSettingsFormSchema,
  type SiteSettingsFormValues,
} from "../site-settings.schema";
import { SiteBrandImages, SiteSharingImage } from "./site-settings-images";

type SettingsField = {
  name: keyof SiteSettingsFormValues;
  type?: "tel" | "email" | "url" | "textarea";
  autoComplete?: string;
  required?: boolean;
};

const sections: {
  key: "branding" | "contact" | "seo";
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
];

function SiteSettingsField({
  field,
  registration,
  error,
}: {
  field: SettingsField;
  registration: UseFormRegisterReturn;
  error?: string;
}) {
  const t = useTranslations("siteSettings");
  const id = useId();
  const inputProps = {
    id,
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

export function SiteSettingsScreen({
  actorId,
  initialValues,
}: {
  actorId: string;
  initialValues: SiteSettingsFormValues;
}) {
  const t = useTranslations("siteSettings");
  const dashboard = useTranslations("dashboard");
  const isMobile = useIsMobile();
  const [activeSection, setActiveSection] = useState("branding");
  const draftKey = `site-settings-draft:${actorId}`;
  const form = useForm({
    resolver: zodResolver(SiteSettingsFormSchema),
    defaultValues: initialValues,
  });
  const { reset } = form;
  const { errors, isDirty } = form.formState;

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(draftKey);

      if (stored) {
        const draft = SiteSettingsFormSchema.safeParse(JSON.parse(stored));

        if (draft.success) {
          reset(draft.data);
        }
      }
    } catch {
      return;
    }
  }, [draftKey, reset]);

  const saveDraft = form.handleSubmit(
    (values) => {
      try {
        window.sessionStorage.setItem(draftKey, JSON.stringify(values));
      } catch {
        toast.add({ type: "error", title: t("draftFailed") });

        return;
      }

      reset(values);
      toast.add({ type: "success", title: t("draftSaved") });
    },
    (fieldErrors) => {
      const section = sections.find(({ fields }) =>
        fields.some(({ name }) => fieldErrors[name]),
      );

      if (section) {
        setActiveSection(section.key);
      }
    },
  );

  return (
    <section className="space-y-6">
      <PageHeading
        title={dashboard("nav.site-settings")}
        description={t("description")}
      />
      <Separator />
      <form noValidate onSubmit={saveDraft}>
        <Tabs
          value={activeSection}
          onValueChange={(value) => setActiveSection(String(value))}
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
              <TabsContent key={key} value={key} className="min-w-0">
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
                    />
                  ))}
                  {key === "branding" && <SiteBrandImages />}
                  {key === "seo" && <SiteSharingImage />}
                </FieldGroup>
              </TabsContent>
            ))}
            <div className="mt-6 max-w-xl space-y-2 border-t pt-4">
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!isDirty}>
                  {t("saveDraft")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => reset()}
                  disabled={!isDirty}
                >
                  {t("discard")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("draftHint")}</p>
            </div>
          </div>
        </Tabs>
      </form>
    </section>
  );
}
