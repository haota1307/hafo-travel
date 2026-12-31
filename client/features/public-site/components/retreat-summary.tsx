import { useTourDuration } from "@/features/tours/use-tour-duration";
import type { ComponentProps, ReactNode } from "react";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TourPageContent } from "@/features/tours/tours.schema";
import type { TourPreview } from "@/features/tours/tour-sections";
import { vndFormatOptions } from "@/lib/utils";
import { RetreatDepartureQuote } from "./retreat-departure-quote";

export function RetreatSummary({
  tour,
  preview,
  titleAction,
  canSubmitInquiry,
  booking,
}: {
  tour: TourPageContent;
  preview?: TourPreview;
  titleAction?: ReactNode;
  canSubmitInquiry: boolean;
  booking?: ComponentProps<typeof RetreatDepartureQuote>["booking"];
}) {
  const t = useTranslations("publicSite");
  const formatDuration = useTourDuration();
  const format = useFormatter();
  const { slug, page, departures, fromPriceVnd, guestAgeRules } = tour;
  const details = [
    { icon: MapPin, value: page.locationLabel },
    {
      icon: CalendarDays,
      value: formatDuration(page) || page.dates,
    },
    { icon: Users, value: page.guests },
  ].filter(({ value }) => value.trim());

  return (
    <aside className="retreat-page-content__sidebar">
      <Card
        className="retreat-page-info gap-3"
        data-tour-section="summary"
        data-tour-selected={preview?.selected === "summary" || undefined}
        onPointerDown={preview && (() => preview.select("summary"))}
      >
        <CardHeader className="p-0">
          <CardTitle className="retreat-price">
            {fromPriceVnd !== undefined && (
              <span>{t("departureQuote.fromAdult")}</span>
            )}
            <strong>
              {fromPriceVnd === undefined
                ? t("priceOnRequest")
                : format.number(fromPriceVnd, vndFormatOptions)}
            </strong>
            {titleAction}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="retreat-summary-details">
            {details.map(({ icon: Icon, value }, index) => (
              <li key={index}>
                <Icon aria-hidden="true" />
                <span>{value}</span>
              </li>
            ))}
          </ul>
        </CardContent>
        <RetreatDepartureQuote
          key={JSON.stringify(booking?.selection)}
          slug={slug}
          departures={departures}
          guestAgeRules={guestAgeRules}
          canSubmitInquiry={canSubmitInquiry}
          editing={Boolean(preview)}
          booking={booking}
        />
      </Card>
    </aside>
  );
}
