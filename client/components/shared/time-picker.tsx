import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type TimePickerProps = Omit<ComponentProps<typeof Input>, "type">;

export function TimePicker({ className, step = 1, ...props }: TimePickerProps) {
  return (
    <Input
      {...props}
      type="time"
      step={step}
      className={cn(
        "appearance-none tabular-nums [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
        className,
      )}
    />
  );
}
