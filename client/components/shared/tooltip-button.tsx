"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { LabeledTooltip } from "./labeled-tooltip";

export function TooltipButton({
  "aria-label": label,
  ...props
}: Omit<ComponentProps<typeof Button>, "title"> & { "aria-label": string }) {
  const button = <Button aria-label={label} {...props} />;

  return (
    <LabeledTooltip label={label}>
      {props.disabled ? <span className="inline-flex">{button}</span> : button}
    </LabeledTooltip>
  );
}
