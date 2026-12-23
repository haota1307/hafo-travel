"use client";

import { useTranslations } from "next-intl";

import { DepartureOperatorChangeSchema } from "../departure-operations.schema";

export function DepartureOperatorHistory({
  detailsJson,
}: {
  detailsJson: string;
}) {
  const t = useTranslations("dashboard.departureOperations");
  let details: unknown;

  try {
    details = JSON.parse(detailsJson);
  } catch {
    return null;
  }

  const change = DepartureOperatorChangeSchema.safeParse(details);

  if (!change.success) {
    return null;
  }

  return (
    <p className="text-sm">
      {t("operatorChange", {
        before: change.data.before?.name ?? t("unassignedOperator"),
        after: change.data.after?.name ?? t("unassignedOperator"),
      })}
    </p>
  );
}
