import { useTourDuration } from "@/features/tours/use-tour-duration";
import { PublicButton } from "@/features/public-site/components/public-button";
import { Fragment } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CalendarDays, MapPin, Sparkles, Star, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PublicImage } from "./public-image";
import type { PublicTourCard } from "@/features/tours/tours.schema";
import { vndFormatOptions } from "@/lib/utils";

const propertyIcons = [MapPin, CalendarDays, Users];

export function TourCardRating({ tour }: { tour: PublicTourCard }) {
  const t = useTranslations("publicSite.tourReviews");
  const format = useFormatter();

  if (!tour.reviewCount || tour.averageRating === undefined) {
    return <p className="body-sm text-muted-foreground">{t("empty")}</p>;
  }

  return (
    <p className="body-sm flex flex-wrap items-center gap-2">
      <Star className="size-4 fill-current text-primary" aria-hidden />
      <span className="font-medium tabular-nums">
        {format.number(tour.averageRating, { maximumFractionDigits: 1 })}/5
      </span>
      <span className="text-muted-foreground">
        {t("total", { count: tour.reviewCount })}
      </span>
    </p>
  );
}

export function RetreatCard({
  retreat,
  preview,
}: {
  retreat: PublicTourCard;
  preview: boolean;
}) {
  const t = useTranslations("publicSite");
  const formatDuration = useTourDuration();
  const format = useFormatter();

  const properties = [...retreat.properties];
  const duration = formatDuration(retreat);

  if (
    duration &&
    (retreat.durationNights !== undefined || properties.length < 2)
  ) {
    properties.splice(1, 0, { label: duration, detail: "" });
  }

  return (
    <Card className="featured-item rounded-none bg-transparent py-0 ring-0">
      <CardContent className="featured-item__text px-0">
        <CardHeader className="featured-item__head px-0">
          <CardTitle
            data-animation="featured-item-head"
            className="h4"
            role="heading"
            aria-level={3}
          >
            {retreat.title.map((line, index) => (
              <Fragment key={index}>
                {index > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </CardTitle>
          <TourCardRating tour={retreat} />
          <div
            data-animation="featured-item-cost"
            className="featured-item__cost"
          >
            {retreat.fromPriceVnd !== undefined && (
              <div className="body-md color-white-60">{t("from")}</div>
            )}
            <div className="body-lg-semibold">
              {retreat.fromPriceVnd === undefined
                ? t("priceOnRequest")
                : format.number(retreat.fromPriceVnd, vndFormatOptions)}
            </div>
          </div>
        </CardHeader>
        <div className="featured-item__body">
          <div className="featured-item__properties">
            {properties.map(({ label, detail }, index) => {
              const Icon = propertyIcons[index];

              return (
                <div
                  key={index}
                  data-animation="featured-item-property"
                  className="featured-item-property"
                >
                  <div className="featured-item-property__title">
                    <div className="title-xs">
                      {label}
                      {detail && (
                        <>
                          {" "}
                          <span className="color-white-60">{detail}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {Icon ? (
                    <Icon
                      className="retreat-property-icon"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="retreat-rating" aria-hidden="true">
                      <Sparkles />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div
            data-animation="featured-item-button"
            className="featured-item__button"
          >
            <PublicButton
              href={preview ? undefined : retreat.publicPath}
              disabled={preview}
              type="button"
              variant="secondary"
            >
              {t("exploreRetreat")}
            </PublicButton>
          </div>
        </div>
      </CardContent>
      {retreat.image && (
        <div className="featured-item__visual">
          <PublicImage
            src={retreat.image}
            alt={retreat.title.join(" ")}
            sizes="(max-width: 599px) 100vw, (max-width: 1099px) 50vw, 40vw"
            data-animation="featured-item-illustration"
            className="featured-item__illustration"
          />
        </div>
      )}
    </Card>
  );
}
