"use client";

import type { ReactNode } from "react";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDashboardLayout } from "./dashboard-layout-context";

export function BulkChoiceMenu<T extends string>({
  label,
  icon,
  choices,
  disabled,
  onSelect,
}: {
  label: string;
  icon: ReactNode;
  choices: { value: T; label: string }[];
  disabled?: boolean;
  onSelect: (value: T) => void;
}) {
  const { container } = useDashboardLayout();

  return (
    <DropdownMenu>
      <LabeledTooltip label={label} portalContainer={container}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              aria-label={label}
              disabled={disabled}
            />
          }
        >
          {icon}
        </DropdownMenuTrigger>
      </LabeledTooltip>
      {container && (
        <DropdownMenuContent
          portalContainer={container}
          side="top"
          sideOffset={12}
          className="w-max max-w-64"
        >
          {choices.map(({ value, label }) => (
            <DropdownMenuItem key={value} onClick={() => onSelect(value)}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}
