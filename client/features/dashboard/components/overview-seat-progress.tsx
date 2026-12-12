import { useFormatter, useTranslations } from "next-intl";

import { Progress } from "@/components/ui/progress";

export function OverviewSeatProgress({
  count,
  capacity,
  compact = false,
}: {
  count: number;
  capacity: number;
  compact?: boolean;
}) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const rate = count / capacity;

  return (
    <div className={compact ? "space-y-1" : "min-w-0 space-y-2"}>
      <div
        className={
          compact
            ? "flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums"
            : "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
        }
      >
        <span
          className={
            compact ? undefined : "text-sm text-muted-foreground tabular-nums"
          }
        >
          {t("departure.confirmedSeatsOverview", { count, capacity })}
        </span>
        <span
          className={
            compact
              ? undefined
              : "text-lg leading-tight font-semibold tabular-nums"
          }
        >
          {format.number(rate, {
            style: "percent",
            maximumFractionDigits: compact ? 0 : 1,
          })}
        </span>
      </div>
      <Progress
        aria-label={t(
          compact ? "departure.occupancyOverview" : "overview.occupancy",
        )}
        value={Math.min(rate * 100, 100)}
      />
    </div>
  );
}
