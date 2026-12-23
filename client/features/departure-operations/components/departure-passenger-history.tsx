"use client";

import { useTranslations } from "next-intl";
import { z } from "zod";

const passengerIdentity = z.object({ name: z.string() }).nullable();
const detailsSchema = z.object({
  bookingCode: z.string(),
  before: passengerIdentity,
  after: passengerIdentity,
});

export function DeparturePassengerHistory({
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

  const change = detailsSchema.safeParse(details);

  if (!change.success) {
    return null;
  }

  return (
    <p className="text-sm">
      {t("passengerChange", {
        code: change.data.bookingCode,
        before: change.data.before?.name ?? t("manifest.unfilled"),
        after: change.data.after?.name ?? t("manifest.unfilled"),
      })}
    </p>
  );
}
