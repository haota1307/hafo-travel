"use client";

import { useState, type Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";

export function FormDatePicker({
  id,
  label,
  value,
  onChange,
  onBlur,
  ref,
  disabled,
  invalid,
  max,
}: {
  id: string;
  label: string;
  value?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  ref: Ref<HTMLButtonElement>;
  disabled: boolean;
  invalid: boolean;
  max?: Date;
}) {
  const locale = useLocale();
  const common = useTranslations("template");
  const { container } = useDashboardLayout();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;

  return (
    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="w-full min-w-0 justify-between border-input bg-transparent font-normal dark:bg-input/30"
            id={id}
            ref={ref}
            onBlur={onBlur}
            disabled={disabled}
            aria-invalid={invalid}
            aria-describedby={invalid ? id + "-error" : undefined}
          />
        }
      >
        {selected ? format(selected, "dd/MM/yyyy") : common("pickADate")}
        <CalendarDays className="text-muted-foreground" />
      </PopoverTrigger>
      {container && (
        <PopoverContent
          portalContainer={container}
          align="start"
          className="w-auto p-0"
        >
          <PopoverTitle className="sr-only">{label}</PopoverTitle>
          <Calendar
            mode="single"
            locale={locale === "vi" ? vi : enUS}
            selected={selected}
            defaultMonth={selected}
            captionLayout={max ? "dropdown" : "label"}
            startMonth={
              max
                ? new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0)
                : undefined
            }
            endMonth={max}
            disabled={max ? { after: max } : undefined}
            onSelect={(date) => {
              onChange(date ? format(date, "yyyy-MM-dd") : "");
              setCalendarOpen(false);
            }}
          />
        </PopoverContent>
      )}
    </Popover>
  );
}
