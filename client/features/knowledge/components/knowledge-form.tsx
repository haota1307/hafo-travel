import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import {
  DashboardSheetFooter,
  DashboardEditFooter,
  SheetDraft,
} from "@/features/dashboard/components/dashboard-sheet";
import {
  DraftSchema,
  LocaleSchema,
  type KnowledgeDraft,
} from "../knowledge.schema";
import { ImportError, readDocument, maxContentLength } from "../read-document";

type FormProps = {
  initial?: KnowledgeDraft;
  pending: boolean;
  onSubmit: (draft: KnowledgeDraft) => void;
  onCancel: () => void;
  footerStart?: ReactNode;
};

export function KnowledgeForm({
  initial,
  pending,
  onSubmit,
  onCancel,
  footerStart,
}: FormProps) {
  const t = useTranslations("Knowledge");
  const locale = useLocale();
  const [reading, setReading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { isDirty, errors },
  } = useForm<KnowledgeDraft>({
    resolver: zodResolver(DraftSchema),
    defaultValues: initial ?? {
      title: "",
      locale: locale === "en" ? "en" : "vi",
      content: "",
    },
  });
  const busy = pending || reading;

  async function load(file: File) {
    setReading(true);
    setError("");
    setFileName("");

    try {
      const draft = await readDocument(file);
      const content = [getValues("content").trim(), draft.content]
        .filter(Boolean)
        .join("\n\n");

      if (content.length > maxContentLength) {
        throw new ImportError("tooLong");
      }

      if (!getValues("title").trim()) {
        setValue("title", draft.title, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }

      setValue("content", content, { shouldDirty: true, shouldValidate: true });
      setFileName(file.name);
    } catch (cause) {
      setError(
        t(`errors.${cause instanceof ImportError ? cause.code : "invalid"}`),
      );
    } finally {
      setReading(false);
    }
  }

  return (
    <form
      className="flex grow shrink-0 flex-col gap-5"
      noValidate
      onSubmit={handleSubmit(onSubmit)}
    >
      <SheetDraft dirty={isDirty} />
      <Field>
        <FieldLabel htmlFor="document-file">{t("importFile")}</FieldLabel>
        <FileDropzone
          id="document-file"
          title={t("dropFile")}
          description={t("importHint")}
          selectLabel={t(reading ? "reading" : "selectFile")}
          accept=".pdf,.docx,.md,.markdown"
          disabled={busy}
          onFiles={([file]) => void load(file)}
        />
        {error && <FieldError>{error}</FieldError>}
        {fileName && (
          <p role="status" className="text-sm wrap-anywhere">
            {t("imported", { file: fileName })}
          </p>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <Field>
          <FieldLabel htmlFor="document-title">
            {t("title")}
            <span aria-hidden className="text-destructive">
              *
            </span>
          </FieldLabel>
          <Input
            id="document-title"
            required
            disabled={busy}
            aria-invalid={!!errors.title}
            maxLength={200}
            {...register("title")}
          />
          {errors.title && <FieldError>{t("missingTitle")}</FieldError>}
        </Field>
        <Controller
          control={control}
          name="locale"
          render={({ field }) => (
            <FormCombobox
              name={field.name}
              required
              searchable={false}
              disabled={busy}
              label={t("language")}
              options={LocaleSchema.options.map((value) => ({
                value,
                label: t(`languages.${value}`),
              }))}
              selection={field}
            />
          )}
        />
      </div>
      <Field>
        <FieldLabel htmlFor="document-content">
          {t("content")}
          <span aria-hidden className="text-destructive">
            *
          </span>
        </FieldLabel>
        <Controller
          control={control}
          name="content"
          render={({ field }) => (
            <>
              <Textarea
                id="document-content"
                className="min-h-64 field-sizing-fixed leading-relaxed"
                required
                disabled={busy}
                aria-invalid={!!errors.content}
                {...field}
              />
              <span className="text-right text-xs text-muted-foreground tabular-nums">
                {field.value.length.toLocaleString(locale)} /{" "}
                {maxContentLength.toLocaleString(locale)}
              </span>
            </>
          )}
        />
        {errors.content && <FieldError>{t("missingText")}</FieldError>}
      </Field>
      <p className="rounded-lg bg-muted px-3 py-2 text-sm leading-relaxed">
        {t("saveHint")}
      </p>
      {initial ? (
        <DashboardEditFooter
          start={footerStart}
          onCancel={onCancel}
          pending={busy}
          disabled={!isDirty}
        />
      ) : (
        <DashboardSheetFooter onClose={onCancel} pending={busy}>
          <Button type="submit" disabled={busy}>
            {t("add")}
          </Button>
        </DashboardSheetFooter>
      )}
    </form>
  );
}
