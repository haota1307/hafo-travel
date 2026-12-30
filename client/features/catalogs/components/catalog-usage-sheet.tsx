"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { Link } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";

type UsageItem = { id: string; title: string };

export function CatalogUsageSheet<T extends UsageItem>({
  name,
  query,
  href,
  onClose,
}: {
  name: string;
  query: UseQueryResult<{ total: number; items: T[] }>;
  href?: (item: T) => string;
  onClose: () => void;
}) {
  const t = useTranslations("catalogs");
  const { data, error } = query;

  return (
    <DashboardSheet onClose={onClose}>
      <DashboardSheetHeader description={t("usage")} title={name} />
      <DashboardSheetBody>
        {query.isError ? (
          <PageError
            status={error instanceof HttpError ? error.status : undefined}
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        ) : !data ? (
          <p role="status">{t("usageLoading")}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {t("usageTotal", { count: data.total })}
            </p>
            {data.total > 0 && (!href || !data.items.length) && (
              <p>{t("usageRestricted")}</p>
            )}
            {href && data.items.length > 0 && (
              <ul className="divide-y rounded-lg border px-3">
                {data.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={href(item)}
                      prefetch={false}
                      className="block py-3 font-medium wrap-anywhere hover:text-table-action focus-visible:text-table-action"
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </DashboardSheetBody>
      <DashboardSheetFooter onClose={onClose} />
    </DashboardSheet>
  );
}
