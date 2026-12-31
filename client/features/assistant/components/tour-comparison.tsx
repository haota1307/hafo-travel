import { useFormatter, useTranslations } from "next-intl";
import {
  Table,
  TableHeader,
  TableRow,
  TableBody,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { MAX_ONLINE_GUESTS } from "@/features/customer-bookings/booking-selection";
import { Link } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import type { AssistantReply } from "../assistant.schema";

type Comparison = NonNullable<AssistantReply["comparison"]>;

export function TourComparison({
  items,
  onNavigate,
}: Comparison & { onNavigate?: () => void }) {
  const t = useTranslations("Assistant.comparison");
  const site = useTranslations("publicSite");
  const format = useFormatter();
  const rows: [
    string,
    (item: Comparison["items"][number]) => string | number | undefined,
  ][] = [
    [
      t("duration"),
      (item) =>
        item.durationDays ? t("days", { count: item.durationDays }) : undefined,
    ],
    [
      t("date"),
      (item) =>
        item.issue === "unavailableDeparture"
          ? t("unavailable")
          : item.departureDate && formatDateOnly(item.departureDate),
    ],
    [
      t("adult"),
      (item) =>
        item.priceVnd != null
          ? format.number(item.priceVnd, vndFormatOptions)
          : undefined,
    ],
    [
      t("total"),
      (item) => {
        if (item.issue === "unavailableDeparture") {
          return undefined;
        }
        if (item.issue) {
          return item.issue === "adultRequired"
            ? site("departureQuote.adultRequired")
            : site(`booking.${item.issue}`, { limit: MAX_ONLINE_GUESTS });
        }

        return item.totalVnd != null
          ? format.number(item.totalVnd, vndFormatOptions)
          : undefined;
      },
    ],
    [t("seats"), (item) => item.remainingSeats],
    [
      t("rating"),
      (item) =>
        item.reviewCount && item.averageRating != null
          ? format.number(item.averageRating, { maximumFractionDigits: 1 }) +
            " / 5 (" +
            item.reviewCount +
            ")"
          : t("noReviews"),
    ],
    [t("highlight"), (item) => item.highlight],
  ];

  return (
    <div className="overflow-hidden rounded-2xl border">
      <Table aria-label={t("title")} className="text-xs">
        <TableHeader className="bg-muted/60">
          <TableRow>
            <TableHead
              scope="col"
              className="sticky left-0 w-20 bg-muted whitespace-normal"
            >
              {t("title")}
            </TableHead>
            {items.map((item) => (
              <TableHead
                key={item.position}
                scope="col"
                className="min-w-28 py-3 align-top whitespace-normal"
              >
                <Link
                  href={item.path}
                  onClick={onNavigate}
                  className="font-semibold text-primary hover:underline"
                >
                  {item.position}. {item.title}
                </Link>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([label, read]) => {
            const values = items.map(read);

            if (values.every((value) => value == null)) {
              return null;
            }

            return (
              <TableRow key={label}>
                <TableHead
                  scope="row"
                  className="sticky left-0 min-w-20 bg-card py-2 text-muted-foreground whitespace-normal"
                >
                  {label}
                </TableHead>
                {items.map((item, index) => (
                  <TableCell
                    key={item.position}
                    className="max-w-48 align-top leading-relaxed whitespace-normal tabular-nums"
                  >
                    {values[index] ?? "—"}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
