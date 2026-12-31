import { useTourDuration } from "@/features/tours/use-tour-duration";
import { Suspense } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  PublicTourCard,
  PublicTourSearch,
} from "@/features/tours/tours.schema";
import { tourListHref, tourSearchParams } from "@/features/tours/tour-search";
import { getPublicTourPage } from "@/features/tours/tours.server";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { PublicButton } from "../components/public-button";
import { PublicImage } from "../components/public-image";
import { TourCardRating } from "../components/retreat-card";
import { SiteMark } from "../components/site-mark";
import { TourListError } from "../components/tour-list-error";
import { TourFilters, TourSearchBar } from "../components/tour-search";
import { photoSource } from "../data/image-assets";

const grid = "grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3";

type TourListProps = { locale: string; search: PublicTourSearch };

export function TourListPage({ locale, search }: TourListProps) {
  const t = useTranslations("publicSite");
  const key = `${locale}-${tourSearchParams(search)}`;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-primary px-5 pt-40 pb-20 text-center text-(--site-overlay-foreground) md:pt-48 md:pb-28">
        <PublicImage
          src={photoSource("-SmvQUbPzGg")}
          alt=""
          decorative
          loading="eager"
          fetchPriority="high"
          sizes="100vw"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-black/65 via-black/35 to-black/50" />
        <p className="site-eyebrow" data-anim="fade-up">
          {t("hero.eyebrow")}
        </p>
        <h1 className="h2 text-balance" data-anim="fade-up">
          {t("exploreRetreats")}
        </h1>
        <TourSearchBar key={search.q} search={search} />
      </section>
      <div className="container pt-10 pb-20 md:pt-14">
        <TourFilters search={search} />
        <Suspense key={key} fallback={<LoadingTours />}>
          <TourResults locale={locale} search={search} />
        </Suspense>
      </div>
    </>
  );
}

function LoadingTours() {
  const t = useTranslations("publicSite.tourList");

  return (
    <div role="status" className={grid}>
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="space-y-4">
          <Skeleton className="aspect-3/2 rounded-xl" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-10 rounded-full" />
        </div>
      ))}
    </div>
  );
}

async function TourResults({ locale, search }: TourListProps) {
  const { page } = search;
  const t = await getTranslations({ locale, namespace: "publicSite" });
  const result = await getPublicTourPage(locale, search).catch(() => null);

  if (!result) {
    return <TourListError />;
  }

  if (!result.items.length) {
    return (
      <div role="status" className="space-y-5 py-16 text-center">
        <p className="body-lg-semibold">
          {t("tourList.total", { count: result.total })}
        </p>
        <p>
          {result.total
            ? t("tourList.missingPage")
            : tourListHref(search) !== "/retreats"
              ? t("tourList.noMatch")
              : t("tourList.empty")}
        </p>
        {page > 1 && (
          <PublicButton href={tourListHref(search)}>
            {t("tourList.first")}
          </PublicButton>
        )}
      </div>
    );
  }

  const pages = Math.ceil(result.total / 12);

  return (
    <>
      <p className="body-lg-semibold mb-6">
        {t("tourList.total", { count: result.total })}
      </p>
      <div className={grid}>
        {result.items.map((tour) => (
          <TourResultCard key={tour.slug} tour={tour} />
        ))}
      </div>
      {pages > 1 && (
        <Pagination
          className="mt-12 items-center gap-5"
          aria-label={t("tourList.pagination")}
        >
          <PublicButton
            variant="secondary"
            withArrow={false}
            disabled={page === 1}
            href={
              page > 1 ? tourListHref(search, { page: page - 1 }) : undefined
            }
            aria-label={t("tourList.previous")}
          >
            <ChevronLeft />
          </PublicButton>
          <span className="body-md">{t("tourList.page", { page, pages })}</span>
          <PublicButton
            variant="secondary"
            withArrow={false}
            disabled={page === pages}
            href={
              page < pages
                ? tourListHref(search, { page: page + 1 })
                : undefined
            }
            aria-label={t("tourList.next")}
          >
            <ChevronRight />
          </PublicButton>
        </Pagination>
      )}
    </>
  );
}

function TourResultCard({ tour }: { tour: PublicTourCard }) {
  const formatDuration = useTourDuration();
  const t = useTranslations("publicSite");
  const format = useFormatter();
  const title = tour.title.join(" ");

  return (
    <Card className="group gap-0 py-0" data-anim="fade-up">
      <div className="grid aspect-3/2 place-items-center overflow-hidden bg-muted">
        {tour.image ? (
          <PublicImage
            src={tour.image}
            alt={title}
            sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
            className="size-full object-cover motion-safe:transition-transform motion-safe:duration-700 group-hover:scale-105"
          />
        ) : (
          <SiteMark className="size-16 text-(--brand-accent)" />
        )}
      </div>
      <CardContent className="flex grow flex-col gap-4 p-5 wrap-anywhere md:p-6">
        {tour.locationLabel && (
          <p className="body-sm flex items-center gap-2 text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {tour.locationLabel}
          </p>
        )}
        <h2 className="text-2xl leading-tight font-medium tracking-tight">
          {title}
        </h2>
        <TourCardRating tour={tour} />
        <div className="body-sm flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground">
          {tour.durationDays && (
            <span className="flex items-center gap-2">
              <Clock className="size-4" aria-hidden />
              {formatDuration(tour)}
            </span>
          )}
          {tour.departureDate && (
            <span className="flex items-center gap-2">
              <CalendarDays className="size-4" aria-hidden />
              <span className="sr-only">{t("tourList.date")}</span>
              <time dateTime={tour.departureDate}>
                {formatDateOnly(tour.departureDate)}
              </time>
            </span>
          )}
        </div>
        <p className="body-lg-semibold mt-auto border-t pt-4">
          {tour.fromPriceVnd === undefined
            ? t("priceOnRequest")
            : t("tourList.from", {
                price: format.number(tour.fromPriceVnd, vndFormatOptions),
              })}
        </p>
        <PublicButton
          href={
            tour.departureId
              ? {
                  pathname: tour.publicPath,
                  query: {
                    departureId: tour.departureId,
                    adultCount: 1,
                    childCount: 0,
                    infantCount: 0,
                  },
                }
              : tour.publicPath
          }
          className="h-11 w-full justify-between"
        >
          {t("tourList.view")}
          <span className="sr-only">{title}</span>
        </PublicButton>
      </CardContent>
    </Card>
  );
}
