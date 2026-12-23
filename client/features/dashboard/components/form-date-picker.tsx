"use client";

import { useState, type ChangeEvent, type Ref } from "react";
import type { DropdownProps } from "@daypicker/react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";
import { enUS, vi } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "@/components/ui/popover";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";

function CalendarDropdown({
  options = [],
  value,
  disabled,
  onChange,
  "aria-label": label,
}: DropdownProps) {
  const { container } = useDashboardLayout();

  return (
    <Select
      modal={false}
      items={options}
      value={Number(value)}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) {
          onChange?.({
            target: { value: String(next) },
          } as ChangeEvent<HTMLSelectElement>);
        }
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={label}
        className="relative gap-1 border-transparent px-1 font-medium hover:bg-accent data-popup-open:bg-accent [&_svg]:size-3.5"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        portalContainer={container}
        alignItemWithTrigger={false}
        className="max-h-[min(16rem,var(--available-height))] min-w-28"
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function FormDatePicker({
  id,
  label,
  value,
  onChange,
  onBlur,
  ref,
  disabled,
  invalid,
  min,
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
  min?: Date;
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
            className="w-full min-w-0 justify-between border-input bg-transparent font-normal disabled:border-input/50 disabled:opacity-100 dark:bg-input/30"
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
            components={{ Dropdown: CalendarDropdown }}
            startMonth={
              min ??
              (max
                ? new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0)
                : undefined)
            }
            endMonth={max}
            disabled={[
              ...(min ? [{ before: min }] : []),
              ...(max ? [{ after: max }] : []),
            ]}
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
