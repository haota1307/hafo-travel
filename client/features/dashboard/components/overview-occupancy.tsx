import { Armchair } from "lucide-react";
import { useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { OverviewSeatProgress } from "./overview-seat-progress";
import { inOverviewRange, type OverviewPeriods } from "../overview-period";

type OccupancyDeparture = {
  id: string;
  departAt: number;
  capacity: number;
  confirmedSeats: number;
};

export function OverviewOccupancy({
  departures,
  periods,
}: {
  departures: readonly OccupancyDeparture[];
  periods: OverviewPeriods;
}) {
  const t = useTranslations("dashboard");

  return (
    <Card className="@container min-w-0">
      <CardContent className="grid gap-3 @xl:grid-cols-[auto_minmax(0,1fr)] @xl:items-center @xl:gap-x-8">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
            <Armchair className="size-4" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold tracking-tight">
            {t("overview.occupancy")}
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {(["current", "previous"] as const).map((period) => {
            const trips = departures.filter((departure) =>
              inOverviewRange(departure.departAt, periods[period]),
            );
            const capacity = trips.reduce(
              (total, trip) => total + trip.capacity,
              0,
            );
            const confirmedSeats = trips.reduce(
              (total, trip) => total + trip.confirmedSeats,
              0,
            );

            return (
              <div key={period} className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {t(
                    period === "current"
                      ? "overview.currentPeriod"
                      : "overview.previousPeriod",
                  )}
                </p>
                {capacity === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("overview.occupancyEmpty")}
                  </p>
                ) : (
                  <OverviewSeatProgress
                    count={confirmedSeats}
                    capacity={capacity}
                  />
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
