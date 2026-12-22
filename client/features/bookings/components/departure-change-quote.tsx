import { useFormatter, useTranslations } from "next-intl";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

export function DepartureChangeQuote({
  departureDate,
  totalVnd,
  priceDifferenceVnd,
}: {
  departureDate?: string;
  totalVnd?: number;
  priceDifferenceVnd?: number;
}) {
  const t = useTranslations("customerBookings.requests");
  const format = useFormatter();

  if (
    !departureDate ||
    totalVnd === undefined ||
    priceDifferenceVnd === undefined
  ) {
    return null;
  }

  return (
    <dl className="grid gap-2 text-sm">
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt>{t("proposedDeparture")}</dt>
        <dd>
          <time dateTime={departureDate}>{formatDateOnly(departureDate)}</time>
        </dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt>{t("proposedTotal")}</dt>
        <dd>{format.number(totalVnd, vndFormatOptions)}</dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt>{t("priceDifference")}</dt>
        <dd>
          {format.number(priceDifferenceVnd, {
            ...vndFormatOptions,
            signDisplay: "exceptZero",
          })}
        </dd>
      </div>
    </dl>
  );
}
