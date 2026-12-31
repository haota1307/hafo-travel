import { useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { Link } from "@/i18n/navigation";
import {
  LocaleSchema,
  type KnowledgeMatch,
  type KnowledgeQuery,
} from "../knowledge.schema";
import { useKnowledgePreview } from "../knowledge.queries";

export function KnowledgePreview() {
  const t = useTranslations("Knowledge");
  const language = useLocale();
  const [locale, setLocale] = useState<KnowledgeQuery["locale"]>(
    language === "en" ? "en" : "vi",
  );
  const [query, setQuery] = useState("");
  const preview = useKnowledgePreview();

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,22rem)_1fr]">
      <form
        className="grid gap-4 rounded-xl border bg-card p-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (query.trim() && !preview.isPending) {
            preview.mutate({ locale, query });
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor="knowledge-query">{t("query")}</FieldLabel>
          <Textarea
            id="knowledge-query"
            className="min-h-32"
            value={query}
            disabled={preview.isPending}
            required
            maxLength={400}
            placeholder={t("queryHint")}
            onChange={(event) => {
              preview.reset();
              setQuery(event.target.value);
            }}
          />
        </Field>
        <FormCombobox
          name="locale"
          label={t("language")}
          required
          searchable={false}
          options={LocaleSchema.options.map((value) => ({
            value,
            label: t(`languages.${value}`),
          }))}
          selection={{
            value: locale,
            onChange: (value) => {
              preview.reset();
              setLocale(LocaleSchema.parse(value));
            },
          }}
          disabled={preview.isPending}
        />
        <Button type="submit" disabled={!query.trim() || preview.isPending}>
          <Search />
          {t(preview.isPending ? "testing" : "preview")}
        </Button>
      </form>
      <div aria-live="polite" aria-busy={preview.isPending} className="min-w-0">
        {preview.data ? (
          <KnowledgeResults items={preview.data} locale={locale} />
        ) : preview.isError ? (
          <p role="alert" className="text-destructive">
            {t("previewFailed")}
          </p>
        ) : (
          <div className="grid min-h-60 place-items-center gap-3 rounded-xl border border-dashed px-5 py-12 text-center text-muted-foreground">
            <div className="grid max-w-sm justify-items-center gap-3">
              <Search className="size-7" />
              <p>{t("queryHelp")}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function KnowledgeResults({
  items,
  locale,
}: {
  items: KnowledgeMatch[];
  locale: KnowledgeQuery["locale"];
}) {
  const t = useTranslations("Knowledge");
  const format = useFormatter();

  if (!items.length) {
    return (
      <p className="p-6 text-center text-muted-foreground">{t("noMatches")}</p>
    );
  }

  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <li key={index} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs text-muted-foreground">
                {t(`kinds.${item.kind}`)}
              </span>
              <h3 className="font-semibold wrap-anywhere">
                {item.kind !== "manual" && item.path ? (
                  <Link
                    href={item.path}
                    locale={locale}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-table-action focus-visible:text-table-action"
                  >
                    {item.title}
                    <ArrowUpRight className="ms-1 inline size-4" />
                  </Link>
                ) : (
                  item.title
                )}
              </h3>
            </div>
            <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
              {t("similarity")}{" "}
              <strong className="text-foreground tabular-nums">
                {format.number(item.similarity, {
                  style: "percent",
                  maximumFractionDigits: 1,
                })}
              </strong>
            </span>
          </div>
          <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {item.excerpt}
          </p>
        </li>
      ))}
    </ol>
  );
}
