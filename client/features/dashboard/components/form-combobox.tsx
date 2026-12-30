"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { usePortalContainer } from "@/components/shared/portal-container";

type Option = {
  value: string;
  label: string;
  disabled?: boolean;
  icon?: ReactNode;
};

export function FormCombobox({
  name,
  label,
  placeholder,
  options,
  defaultValue,
  required,
  disabled,
  searchable = true,
  remoteSearch,
  selection,
}: {
  name: string;
  label: string;
  placeholder?: string;
  options: Option[];
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  remoteSearch?: {
    placeholder: string;
    maxLength?: number;
    onChange: (value: string) => void;
    results?: Option[];
  };
  selection?: {
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    invalid?: boolean;
    describedBy?: string;
  };
}) {
  const id = useId();
  const container = usePortalContainer();
  const t = useTranslations("dashboard");

  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && (
          <span aria-hidden="true" className="ms-1 text-destructive">
            *
          </span>
        )}
      </label>
      <Combobox
        name={name}
        items={options}
        filteredItems={remoteSearch?.results}
        filter={remoteSearch ? null : undefined}
        onInputValueChange={remoteSearch?.onChange}
        {...(selection
          ? {
              value:
                options.find((option) => option.value === selection.value) ??
                null,
              onValueChange: (option: Option | null) =>
                selection.onChange(option?.value ?? ""),
            }
          : {
              defaultValue:
                options.find((option) => option.value === defaultValue) ??
                options[0] ??
                null,
            })}
        isItemEqualToValue={(item, value) => item?.value === value?.value}
        required={required}
        disabled={disabled}
      >
        <ComboboxTrigger
          id={id}
          onBlur={selection?.onBlur}
          aria-invalid={selection?.invalid}
          aria-describedby={selection?.describedBy}
          render={
            <Button
              variant="outline"
              type="button"
              className="w-full min-w-0 justify-between border-input bg-transparent font-normal disabled:border-input/50 disabled:opacity-100 dark:bg-input/30"
            />
          }
        >
          <span className="truncate">
            <ComboboxValue placeholder={placeholder ?? label} />
          </span>
        </ComboboxTrigger>
        {container && (
          <ComboboxContent
            portalContainer={container}
            className="min-w-(--anchor-width)"
          >
            {searchable && (
              <ComboboxInput
                aria-label={label}
                placeholder={remoteSearch?.placeholder ?? t("filterSearch")}
                maxLength={remoteSearch?.maxLength}
                showTrigger={false}
              />
            )}
            <ComboboxEmpty>{t("noResults")}</ComboboxEmpty>
            <ComboboxList>
              {(option: Option) => (
                <ComboboxItem
                  key={option.value}
                  value={option}
                  disabled={option.disabled}
                >
                  {option.icon}
                  {option.label}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        )}
      </Combobox>
    </div>
  );
}
