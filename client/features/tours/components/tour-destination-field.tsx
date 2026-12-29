"use client";

import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePortalContainer } from "@/components/shared/portal-container";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { useTourDestinations, type TourReader } from "../tours.queries";
import type { TourLocale } from "../tours.schema";

export function TourDestinationField({
  reader,
  language = "vi",
  value,
  onChange,
  required,
  disabled,
  invalid,
}: {
  reader: TourReader;
  value: string[];
  language?: TourLocale;
  onChange: (ids: string[], label: string, previousLabel: string) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const id = useId();
  const anchor = useComboboxAnchor();
  const container = usePortalContainer();
  const locale = useLocale();
  const t = useTranslations("catalogs");
  const tour = useTranslations("tourManagement");
  const dashboard = useTranslations("dashboard");
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useTourDestinations(reader);
  const options = new Map(data.map((item) => [item.id, item]));
  const items = data.filter(({ active }) => active).map(({ id }) => id);

  function displayLabel(ids: string[]) {
    const key = language === "vi" ? "nameVi" : "nameEn";

    return ids.map((id) => options.get(id)?.[key]).join(" – ");
  }

  function label(id: string) {
    const option = options.get(id);

    if (!option) {
      return id;
    }

    const name = locale === "vi" ? option.nameVi : option.nameEn;

    return option.active ? name : `${name} (${t("inactive")})`;
  }

  function optionLabel(id: string) {
    const option = options.get(id);
    const alternate = locale === "vi" ? option?.nameEn : option?.nameVi;
    const name = label(id);

    return alternate && alternate !== name ? `${name} · ${alternate}` : name;
  }

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>
        {t("tab")}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      {isError ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          {t("loadFailed")}
          <Button
            type="button"
            variant="outline"
            onClick={() => void refetch()}
          >
            {tour("workspace.retry")}
          </Button>
        </div>
      ) : isPending ? (
        <span className="text-sm text-muted-foreground">{t("loading")}</span>
      ) : (
        <Combobox
          multiple
          items={items}
          value={value}
          itemToStringLabel={optionLabel}
          disabled={disabled}
          onValueChange={(ids) =>
            onChange(ids, displayLabel(ids), displayLabel(value))
          }
        >
          <ComboboxChips ref={anchor}>
            {value.map((id) => (
              <ComboboxChip
                key={id}
                className="h-auto max-w-full whitespace-normal wrap-anywhere"
              >
                {label(id)}
              </ComboboxChip>
            ))}
            <ComboboxChipsInput
              id={id}
              aria-required={required}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-error` : undefined}
              placeholder={items.length ? t("search") : t("empty")}
            />
          </ComboboxChips>
          {container && (
            <ComboboxContent anchor={anchor} portalContainer={container}>
              <ComboboxEmpty>{dashboard("noResults")}</ComboboxEmpty>
              <ComboboxList>
                {(id: string) => (
                  <ComboboxItem key={id} value={id}>
                    {optionLabel(id)}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          )}
        </Combobox>
      )}
      {invalid && (
        <FieldError id={`${id}-error`}>
          {tour("destinationRequired")}
        </FieldError>
      )}
    </Field>
  );
}
