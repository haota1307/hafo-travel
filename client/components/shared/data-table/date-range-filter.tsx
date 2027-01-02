"use client";

import { useState, type ReactElement } from "react";
import { formatISO, parseISO } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { CalendarDays, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";

const emptyRange = { from: "", to: "" };

export type DateRangeFilterValue = typeof emptyRange;

export function DateRangeCalendar({
  value,
  onChange,
}: {
  value: DateRangeFilterValue;
  onChange: (value: DateRangeFilterValue) => void;
}) {
  const t = useTranslations("dashboardCommon");
  const locale = useLocale();
  const isMobile = useIsMobile();
  const from = value.from ? parseISO(value.from) : undefined;
  const to = value.to ? parseISO(value.to) : undefined;

  return (
    <Calendar
      mode="range"
      resetOnSelect
      numberOfMonths={isMobile ? 1 : 2}
      locale={locale === "vi" ? vi : enUS}
      labels={{
        labelPrevious: () => t("previousMonth"),
        labelNext: () => t("nextMonth"),
      }}
      defaultMonth={from ?? to}
      selected={from || to ? { from, to } : undefined}
      onSelect={(range) =>
        onChange({
          from: range?.from
            ? formatISO(range.from, { representation: "date" })
            : "",
          to: range?.to ? formatISO(range.to, { representation: "date" }) : "",
        })
      }
    />
  );
}

export function DataTableDateRangeFilter({
  title,
  value,
  onChange,
  container,
  trigger,
}: {
  title: string;
  value?: DateRangeFilterValue;
  onChange: (value?: DateRangeFilterValue) => void;
  container: HTMLElement | null;
  trigger?: ReactElement;
}) {
  const t = useTranslations("dashboardCommon");
  const formatter = useFormatter();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? emptyRange);
  const hasSelection = Boolean(draft.from || draft.to);

  function formatDate(date: string) {
    return formatter.dateTime(new Date(date), {
      day: "2-digit",
      month: locale === "vi" ? "2-digit" : "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  const from = value?.from;
  const to = value?.to;
  const summary =
    from && to
      ? from === to
        ? formatDate(from)
        : formatDate(from) + " – " + formatDate(to)
      : from
        ? t("fromDate") + " " + formatDate(from)
        : to
          ? t("toDate") + " " + formatDate(to)
          : undefined;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setDraft(value ?? emptyRange);
        }

        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger
        render={
          trigger ?? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-2 rounded-md border-dashed px-2.5 text-sm shadow-xs"
              aria-label={summary && `${title} · ${summary}`}
            >
              <CalendarDays className="size-4" />
              {summary ?? title}
            </Button>
          )
        }
      />
      {container && (
        <PopoverContent
          portalContainer={container}
          align="start"
          className="w-auto max-w-[calc(100vw-2rem)] gap-0 p-0"
        >
          <PopoverTitle className="sr-only">{title}</PopoverTitle>
          <DateRangeCalendar value={draft} onChange={setDraft} />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t p-2">
            {hasSelection && (
              <div className="me-auto flex flex-wrap gap-1">
                {(["from", "to"] as const).map((field) => {
                  const date = draft[field];
                  const label = t(field === "from" ? "fromDate" : "toDate");

                  return date ? (
                    <Button
                      key={field}
                      type="button"
                      variant="secondary"
                      size="xs"
                      aria-label={
                        t("clearDate", { label }) + " · " + formatDate(date)
                      }
                      onClick={() =>
                        setDraft((previous) => ({ ...previous, [field]: "" }))
                      }
                    >
                      {formatDate(date)}
                      <X />
                    </Button>
                  ) : null;
                })}
              </div>
            )}
            {summary && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange();
                  setOpen(false);
                }}
              >
                {t("clearFilters")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onChange(hasSelection ? draft : undefined);
                setOpen(false);
              }}
            >
              {t("applyFilters")}
            </Button>
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
}
