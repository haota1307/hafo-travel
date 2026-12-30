"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePortalContainer } from "@/components/shared/portal-container";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { DestinationSheet } from "@/features/catalogs/components/destination-sheet";
import { useDestinations } from "@/features/catalogs/destinations.queries";
import { normalizeSearch } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useTourDestinations, type TourReader } from "../tours.queries";
import type { TourLocale } from "../tours.schema";

export function TourDestinationField({
  reader,
  permissions,
  language = "vi",
  value,
  onChange,
  required,
  disabled,
  invalid,
}: {
  reader: TourReader;
  permissions: string[];
  value: string[];
  language?: TourLocale;
  onChange: (ids: string[], label: string, previousLabel: string) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const id = useId();
  const container = usePortalContainer();
  const locale = useLocale();
  const t = useTranslations("catalogs");
  const tour = useTranslations("tourManagement");
  const dashboard = useTranslations("dashboard");
  const { canCreate } = usePagePermissions(
    "catalogs",
    permissions,
    "destinations",
  );
  const [creating, setCreating] = useState("");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { save } = useDestinations(reader, false);
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useTourDestinations(reader);
  const options = new Map(data.map((item) => [item.id, item]));
  const nameKey = language === "vi" ? "nameVi" : "nameEn";
  const query = normalizeSearch(search);
  const items = data
    .filter(
      ({ active, nameVi, nameEn }) =>
        active && normalizeSearch(nameVi + " " + nameEn).includes(query),
    )
    .map(({ id }) => id);
  const suggestion = !items.length && canCreate && query ? search.trim() : "";

  if (suggestion) {
    items.push("create");
  }

  function displayLabel(ids: string[]) {
    return ids.map((id) => options.get(id)?.[nameKey]).join(" – ");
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
    if (id === "create") {
      return t("suggestAdd", { name: suggestion });
    }

    const option = options.get(id);
    const alternate = locale === "vi" ? option?.nameEn : option?.nameVi;
    const name = label(id);

    return alternate && alternate !== name ? `${name} · ${alternate}` : name;
  }

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>
        {t("tabs.destinations")}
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
          open={open}
          onOpenChange={(next) => {
            setOpen(next);

            if (!next) {
              setSearch("");
            }
          }}
          inputValue={search}
          onInputValueChange={setSearch}
          filter={null}
          items={items}
          value={value}
          itemToStringLabel={optionLabel}
          disabled={disabled}
          onValueChange={(ids) => {
            if (ids.includes("create")) {
              setOpen(false);
              setCreating(suggestion);
              setSearch("");

              return;
            }

            onChange(ids, displayLabel(ids), displayLabel(value));
          }}
        >
          <div className="grid min-w-0">
            <ComboboxTrigger
              id={id}
              aria-label={t("tabs.destinations")}
              aria-required={required}
              aria-invalid={invalid}
              aria-describedby={[`${id}-selection`, invalid && `${id}-error`]
                .filter(Boolean)
                .join(" ")}
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="col-start-1 row-start-1 h-full min-h-9 w-full justify-end border-input bg-transparent px-2.5 font-normal dark:bg-input/30"
                />
              }
            >
              {!value.length && (
                <span className="me-auto truncate text-muted-foreground">
                  {t("select")}
                </span>
              )}
            </ComboboxTrigger>
            <div
              id={`${id}-selection`}
              className="pointer-events-none relative col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-1 py-1 ps-1.5 pe-9"
            >
              {value.map((item) => (
                <span
                  key={item}
                  className="inline-flex min-h-6 max-w-full items-center gap-1 rounded-md bg-muted ps-2 pe-1 text-sm"
                >
                  <span className="wrap-anywhere">{label(item)}</span>
                  <button
                    type="button"
                    aria-label={t("removeSelection", { name: label(item) })}
                    disabled={disabled}
                    className="pointer-events-auto grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                    onClick={() => {
                      const ids = value.filter((id) => id !== item);

                      onChange(ids, displayLabel(ids), displayLabel(value));
                    }}
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
          {container && (
            <ComboboxContent
              portalContainer={container}
              className="min-w-(--anchor-width)"
            >
              <ComboboxInput
                aria-label={t("search")}
                placeholder={t("search")}
                showTrigger={false}
                maxLength={160}
              />
              <ComboboxEmpty>{dashboard("noResults")}</ComboboxEmpty>
              <ComboboxList>
                {(id: string) => (
                  <ComboboxItem key={id} value={id}>
                    {id === "create" && <Plus />}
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
      {canCreate && creating && (
        <DestinationSheet
          editing
          quickCreate
          initialName={creating}
          pending={save.isPending}
          onClose={() => setCreating("")}
          onSave={(values) =>
            save.mutate(
              { values },
              {
                onSuccess: (destination) => {
                  const previousLabel = displayLabel(value);
                  const nextLabel = [previousLabel, destination[nameKey]]
                    .filter(Boolean)
                    .join(" – ");

                  onChange(
                    [...value, destination.id],
                    nextLabel,
                    previousLabel,
                  );
                  setCreating("");
                  toast.add({ type: "success", title: t("saved") });
                },
                onError: () => toast.add({ type: "error", title: t("failed") }),
              },
            )
          }
        />
      )}
    </Field>
  );
}
