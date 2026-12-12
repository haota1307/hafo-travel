"use client";

import { useState } from "react";
import { formatISO, parseISO } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { CalendarDays, CalendarRange } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { DateRange } from "@daypicker/react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { useDashboardLayout } from "./dashboard-layout-context";
import {
  getVietnamDate,
  overviewPresets,
  vietnamTimeZone,
  type OverviewPeriods,
  type OverviewRange,
  type OverviewSelection,
} from "../overview-period";

export function OverviewPeriodFilter({
  selection,
  periods,
  onChange,
}: {
  selection: OverviewSelection;
  periods: OverviewPeriods;
  onChange: (selection: OverviewSelection) => void;
}) {
  const t = useTranslations("dashboard.overview");
  const table = useTranslations("template");
  const audit = useTranslations("auditLogs");
  const formatter = useFormatter();
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>();

  function startEditing() {
    const end = periods.current.end - 1;

    setDraft({
      from: parseISO(
        getVietnamDate(periods.current.start).toISOString().slice(0, 10),
      ),
      to: parseISO(getVietnamDate(end).toISOString().slice(0, 10)),
    });
    setOpen(true);
  }

  function formatRange(range: OverviewRange) {
    const dateOptions = {
      day: "2-digit",
      month: locale === "vi" ? "2-digit" : "short",
      year: "numeric",
      timeZone: vietnamTimeZone,
    } as const;
    const from = formatter.dateTime(new Date(range.start), dateOptions);
    const to = formatter.dateTime(new Date(range.end - 1), dateOptions);

    if (selection.preset === "today") {
      const time = formatter.dateTime(new Date(range.end - 1), {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: vietnamTimeZone,
      });

      return `${from} · ${t("untilTime", { time })}`;
    }

    return from === to ? from : `${from} – ${to}`;
  }

  return (
    <div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={selection.preset}
          items={overviewPresets.map((preset) => ({
            value: preset,
            label: t(`periods.${preset}`),
          }))}
          onValueChange={(preset) => {
            if (preset === "custom") {
              startEditing();
            } else if (preset) {
              onChange({ preset });
            }
          }}
        >
          <SelectTrigger
            aria-label={t("periodLabel")}
            className="min-w-36 bg-card"
          >
            <CalendarDays className="size-4 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          {container && (
            <SelectContent portalContainer={container} align="end">
              {overviewPresets.map((preset) => (
                <SelectItem key={preset} value={preset}>
                  {t(`periods.${preset}`)}
                </SelectItem>
              ))}
            </SelectContent>
          )}
        </Select>
        <Popover
          open={open}
          onOpenChange={(nextOpen) => {
            if (nextOpen) {
              startEditing();
            } else {
              setOpen(false);
            }
          }}
        >
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                aria-label={t("dateRange")}
                size="icon"
              />
            }
          >
            <CalendarRange />
          </PopoverTrigger>
          {container && (
            <PopoverContent
              portalContainer={container}
              align="end"
              className="w-auto max-w-[calc(100vw-2rem)] gap-0 p-0"
            >
              <PopoverTitle className="sr-only">{t("dateRange")}</PopoverTitle>
              <Calendar
                mode="range"
                resetOnSelect
                numberOfMonths={isMobile ? 1 : 2}
                locale={locale === "vi" ? vi : enUS}
                labels={{
                  labelPrevious: () => table("previousMonth"),
                  labelNext: () => table("nextMonth"),
                }}
                defaultMonth={draft?.from}
                selected={draft}
                onSelect={setDraft}
              />
              <div className="flex justify-end gap-2 border-t p-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOpen(false)}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!draft?.from || !draft.to}
                  onClick={() => {
                    if (draft?.from && draft.to) {
                      onChange({
                        preset: "custom",
                        from: formatISO(draft.from, { representation: "date" }),
                        to: formatISO(draft.to, { representation: "date" }),
                      });
                      setOpen(false);
                    }
                  }}
                >
                  {audit("applyFilters")}
                </Button>
              </div>
            </PopoverContent>
          )}
        </Popover>
      </div>
      <div
        aria-live="polite"
        className="flex flex-col gap-0.5 text-xs sm:items-end"
      >
        <span className="font-medium text-foreground">
          {formatRange(periods.current)}
        </span>
        <span className="text-muted-foreground">
          {t("comparison", { period: formatRange(periods.previous) })}
        </span>
      </div>
    </div>
  );
}
