"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { GuestAgeRulesSchema, type GuestAgeRules } from "../tours.schema";

export function TourGuestAgeRules({
  rules,
  onSave,
  pending,
}: {
  rules?: GuestAgeRules;
  onSave?: (rules: GuestAgeRules | null) => void;
  pending: boolean;
}) {
  const t = useTranslations("tourManagement.guestAgeRules");
  const id = useId();
  const [draft, setDraft] = useState<Partial<GuestAgeRules>>(rules ?? {});
  const [submitted, setSubmitted] = useState(false);
  const validation = GuestAgeRulesSchema.safeParse(draft);
  const disabled = pending || !onSave;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);

        if (validation.success && !disabled) {
          onSave?.(validation.data);
        }
      }}
    >
      <fieldset className="grid gap-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">{t("title")}</legend>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        {(["childMinAge", "adultMinAge"] as const).map((field) => {
          const inputId = `${id}-${field}`;
          const invalid =
            submitted &&
            !validation.success &&
            validation.error.issues.some(({ path }) => path[0] === field);

          return (
            <Field key={field} data-invalid={invalid}>
              <FieldLabel htmlFor={inputId}>
                {t(field)}
                {onSave && (
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                )}
              </FieldLabel>
              <IntegerInput
                id={inputId}
                value={draft[field]}
                disabled={disabled}
                required={Boolean(onSave)}
                aria-invalid={invalid}
                aria-describedby={invalid ? `${inputId}-error` : undefined}
                onValueChange={(value) =>
                  setDraft({ ...draft, [field]: value })
                }
              />
              {invalid && (
                <FieldError id={`${inputId}-error`}>{t("invalid")}</FieldError>
              )}
            </Field>
          );
        })}
        {onSave && (
          <div className="flex flex-wrap justify-end gap-2">
            {rules && (
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => onSave(null)}
              >
                {t("clear")}
              </Button>
            )}
            <Button type="submit" disabled={disabled}>
              {t("save")}
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
