import { Armchair } from "lucide-react";
import { useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { OverviewSeatProgress } from "./overview-seat-progress";
import { OverviewSampleBadge } from "./overview-kpi";
import { inOverviewRange, type OverviewRange } from "../overview-period";
import type { OverviewDeparture, OverviewOrder } from "../overview-data";

export function OverviewOccupancy({
  departures,
  orders,
  range,
}: {
  departures: readonly OverviewDeparture[];
  orders: readonly OverviewOrder[];
  range: OverviewRange;
}) {
  const t = useTranslations("dashboard");
  const departureIds = new Set<string>();
  let capacity = 0;
  let confirmedSeats = 0;

  for (const departure of departures) {
    if (inOverviewRange(departure.departAt, range)) {
      departureIds.add(departure.id);
      capacity += departure.capacity;
    }
  }

  for (const order of orders) {
    if (order.status === "confirmed" && departureIds.has(order.departureId)) {
      confirmedSeats += order.guestCount;
    }
  }

  return (
    <Card className="@container min-w-0">
      <CardContent className="grid gap-3 @xl:grid-cols-[auto_minmax(0,1fr)] @xl:items-center @xl:gap-x-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
              <Armchair className="size-4" aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold tracking-tight">
              {t("overview.occupancy")}
            </h2>
          </div>
          <OverviewSampleBadge />
        </div>
        {capacity === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("overview.occupancyEmpty")}
          </p>
        ) : (
          <OverviewSeatProgress count={confirmedSeats} capacity={capacity} />
        )}
      </CardContent>
    </Card>
  );
}
