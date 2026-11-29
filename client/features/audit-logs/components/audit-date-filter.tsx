"use client";

import { useState } from "react";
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

import type { AuditDateRange } from "../audit-logs.schema";

const emptyRange = { from: "", to: "" };

export function AuditDateFilter({
  value,
  onChange,
  container,
}: {
  value?: AuditDateRange;
  onChange: (value?: AuditDateRange) => void;
  container: HTMLElement | null;
}) {
  const t = useTranslations("auditLogs");
  const table = useTranslations("template");
  const formatter = useFormatter();
  const locale = useLocale();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? emptyRange);
  const selection =
    draft.from || draft.to
      ? {
          from: draft.from ? parseISO(draft.from) : undefined,
          to: draft.to ? parseISO(draft.to) : undefined,
        }
      : undefined;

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
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-2 rounded-md border-dashed px-2.5 text-sm shadow-xs"
            aria-label={summary && `${t("fields.time")} · ${summary}`}
          />
        }
      >
        <CalendarDays className="size-4" />
        {summary ?? t("fields.time")}
      </PopoverTrigger>
      {container && (
        <PopoverContent
          portalContainer={container}
          align="start"
          className="w-auto max-w-[calc(100vw-2rem)] gap-0 p-0"
        >
          <PopoverTitle className="sr-only">{t("fields.time")}</PopoverTitle>
          <Calendar
            mode="range"
            resetOnSelect
            numberOfMonths={isMobile ? 1 : 2}
            locale={locale === "vi" ? vi : enUS}
            className="p-2.5"
            formatters={{
              formatCaption: (month) =>
                `${month.toLocaleDateString(locale, { month: "long" })} ${month.getFullYear()}`,
              ...(locale === "vi" && {
                formatWeekdayName: (day: Date) =>
                  day.toLocaleDateString(locale, { weekday: "narrow" }),
              }),
            }}
            labels={{
              labelPrevious: () => table("previousMonth"),
              labelNext: () => table("nextMonth"),
            }}
            defaultMonth={selection?.from ?? selection?.to}
            selected={selection}
            onSelect={(range) =>
              setDraft({
                from: range?.from
                  ? formatISO(range.from, { representation: "date" })
                  : "",
                to: range?.to
                  ? formatISO(range.to, { representation: "date" })
                  : "",
              })
            }
          />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t p-2">
            {selection && (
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
                {table("clearFilters")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onChange(selection ? draft : undefined);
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
