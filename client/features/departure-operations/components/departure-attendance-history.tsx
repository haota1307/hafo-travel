import { useTranslations } from "next-intl";

import { DepartureAttendanceHistorySchema } from "../departure-attendance.schema";

export function DepartureAttendanceHistory({
  detailsJson,
}: {
  detailsJson: string;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const booking = useTranslations("dashboard.booking");
  let value: unknown;

  try {
    value = JSON.parse(detailsJson);
  } catch {
    return null;
  }

  const result = DepartureAttendanceHistorySchema.safeParse(value);

  if (!result.success) {
    return null;
  }

  return (
    <ul className="text-sm text-muted-foreground">
      {result.data.changes.map(
        ({ rowKey, passengerName, ageGroup, before, after }) => (
          <li key={rowKey}>
            {result.data.bookingCode} ·{" "}
            {passengerName ?? t("manifest.unfilled")} ({booking(ageGroup)}) ·{" "}
            {t(`attendance.statuses.${before}`)} →{" "}
            {t(`attendance.statuses.${after}`)}
          </li>
        ),
      )}
    </ul>
  );
}
