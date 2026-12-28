"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { usePortalContainer } from "./portal-container";

export function LabeledTooltip({
  label,
  children,
  portalContainer,
  side,
}: {
  label?: string;
  children: React.ReactElement;
  portalContainer?: React.ComponentProps<
    typeof TooltipContent
  >["portalContainer"];
  side?: React.ComponentProps<typeof TooltipContent>["side"];
}) {
  const container = usePortalContainer();

  if (!label) {
    return children;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        portalContainer={
          portalContainer === undefined
            ? (container ?? undefined)
            : portalContainer
        }
        className="wrap-anywhere"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
