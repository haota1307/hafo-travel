import { useFormatter, useTranslations } from "next-intl";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { OverviewSampleBadge } from "./overview-kpi";
import { inOverviewRange, type OverviewRange } from "../overview-period";
import type { OverviewInquiry } from "../overview-data";

const statusColors = {
  new: "bg-(--overview-status-error)",
  working: "bg-(--overview-status-info)",
  closed: "bg-(--overview-status-success)",
} satisfies Record<OverviewInquiry["status"], string>;

export function OverviewInquiryStats({
  inquiries,
  range,
}: {
  inquiries: readonly OverviewInquiry[];
  range: OverviewRange;
}) {
  const t = useTranslations("dashboard.overview");
  const statusLabel = useTranslations("dashboard.statuses");
  const format = useFormatter();
  const counts = { new: 0, working: 0, closed: 0 };
  let total = 0;

  for (const inquiry of inquiries) {
    if (inOverviewRange(inquiry.createdAt, range)) {
      counts[inquiry.status]++;
      total++;
    }
  }

  const statuses = [
    { status: "new", count: counts.new },
    { status: "working", count: counts.working },
    { status: "closed", count: counts.closed },
  ] as const;

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">
          {t("inquiryStats")}
        </h2>
        <OverviewSampleBadge />
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("emptyPeriod")}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 items-end gap-x-4">
              <div>
                <dt className="text-sm leading-snug text-muted-foreground">
                  {t("inquiriesReceived")}
                </dt>
                <dd className="mt-1 text-2xl leading-tight font-semibold tracking-tight tabular-nums">
                  {format.number(total)}
                </dd>
              </div>
              <div className="text-right">
                <dt className="text-sm leading-snug text-muted-foreground">
                  {t("inquiryCompletionRate")}
                </dt>
                <dd className="mt-1 text-2xl leading-tight font-semibold tracking-tight tabular-nums">
                  {format.number(counts.closed / total, {
                    style: "percent",
                    maximumFractionDigits: 1,
                  })}
                </dd>
              </div>
            </dl>
            <div
              aria-hidden="true"
              className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted"
            >
              {statuses
                .filter(({ count }) => count > 0)
                .map(({ status, count }) => (
                  <span
                    key={status}
                    className={cn("min-w-0 basis-0", statusColors[status])}
                    style={{ flexGrow: count }}
                  />
                ))}
            </div>
            <dl className="mt-3 divide-y divide-border/70">
              {statuses.map(({ status, count }) => (
                <div
                  key={status}
                  className="flex items-center justify-between gap-3 py-2 last:pb-0"
                >
                  <dt className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        statusColors[status],
                      )}
                    />
                    <span>{statusLabel(status)}</span>
                  </dt>
                  <dd className="shrink-0 text-sm font-medium tabular-nums">
                    {format.number(count)}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  );
}
