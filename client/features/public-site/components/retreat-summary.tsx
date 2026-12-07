import type { ReactNode } from "react";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { PublicTourDetail } from "@/features/tours/tours.schema";
import type { TourPreview } from "@/features/tours/tour-sections";
import { publicSiteConfig } from "../site.config";
import { PublicButton } from "./public-button";
import {
  RetreatNavigation,
  type RetreatNavigationEntry,
} from "./retreat-navigation";

export function RetreatSummary({
  tour,
  visible,
  preview,
  titleAction,
}: {
  tour: PublicTourDetail;
  visible: readonly RetreatNavigationEntry[];
  preview?: TourPreview;
  titleAction?: ReactNode;
}) {
  const t = useTranslations("publicSite");
  const format = useFormatter();
  const { slug, page, departures, fromPriceVnd } = tour;
  const price = (value: number) =>
    format.number(value, {
      style: "currency",
      currency: publicSiteConfig.currency,
      maximumFractionDigits: 0,
    });
  const details = [
    { icon: MapPin, value: page.locationLabel },
    {
      icon: CalendarDays,
      value:
        page.dates ||
        (page.durationDays
          ? t("tourDuration", { count: page.durationDays })
          : ""),
    },
    { icon: Users, value: page.guests },
  ].filter(({ value }) => value.trim());

  return (
    <aside className="retreat-page-content__sidebar">
      <Card
        className="retreat-page-info gap-6 p-6"
        data-tour-section="summary"
        data-tour-selected={preview?.selected === "summary" || undefined}
        onPointerDown={preview && (() => preview.select("summary"))}
      >
        <CardHeader className="p-0">
          <CardTitle className="retreat-price">
            <span>{t("from")}</span>
            <strong>
              {fromPriceVnd === undefined
                ? t("priceOnRequest")
                : price(fromPriceVnd)}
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
        {departures.length > 0 && (
          <section className="retreat-departures">
            <h2 className="body-lg">{t("tourDepartures")}</h2>
            <ul className="retreat-summary-details">
              {departures.map(({ departureDate, priceVnd }, index) => (
                <li
                  key={`${departureDate}-${index}`}
                  className="justify-between"
                >
                  <time dateTime={departureDate}>
                    {format.dateTime(new Date(`${departureDate}T00:00:00Z`), {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    })}
                  </time>
                  <strong>{price(priceVnd)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Separator />
        <RetreatNavigation className="mobile-hidden" visible={visible} />
        <PublicButton
          href={
            preview
              ? undefined
              : { pathname: "/contacts", query: { retreat: slug } }
          }
          disabled={Boolean(preview)}
          type="button"
        >
          {t("getInTouch")}
        </PublicButton>
      </Card>
    </aside>
  );
}
