import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const statusToneStyles = {
  success:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  error: "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  neutral: "border-border bg-muted text-muted-foreground",
};

export type StatusBadgeTone = keyof typeof statusToneStyles;

export function StatusBadge({
  children,
  className,
  tone,
}: {
  children: ReactNode;
  className?: string;
  tone?: StatusBadgeTone;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        tone && statusToneStyles[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
