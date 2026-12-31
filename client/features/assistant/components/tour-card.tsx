import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  MessagesSquare,
  Users,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { getGuestCounts } from "@/features/departures/departure-selection";
import { PublicImage } from "@/features/public-site/components/public-image";
import { SiteMark } from "@/features/public-site/components/site-mark";
import { usePublicTours } from "@/features/tours/tours.queries";
import type { TourLocale } from "@/features/tours/tours.schema";
import type { PublicDepartureQuote } from "@/features/cart/cart.schema";
import { Link } from "@/i18n/navigation";
import { formatDateOnly } from "@/lib/format-date-time";
import type { AssistantReply } from "../assistant.schema";
import type { TourSelection } from "../selection";

type CardTour = AssistantReply["tours"][number] | PublicDepartureQuote;

export type TourActions = {
  onConsult?: (message: string, selection: TourSelection) => void;
  onNavigate?: () => void;
};

function TourCover({ slug }: { slug: string }) {
  const locale = useLocale() as TourLocale;
  const { data } = usePublicTours(locale);
  const image = data?.find((item) => item.slug === slug)?.image;
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative grid min-h-22 place-items-center overflow-hidden rounded-lg bg-accent @sm:row-span-2">
      <SiteMark className="size-8 text-primary/40" />
      {image && !failed && (
        <PublicImage
          src={image}
          alt=""
          sizes="144px"
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export function TourCard({
  tour,
  onConsult,
  onNavigate,
  children,
}: TourActions & { tour: CardTour; children?: ReactNode }) {
  const t = useTranslations("Assistant");
  const group = useTranslations("publicSite.departureQuote");
  const format = useFormatter();
  const { slug, departureId, departureDate, title } = tour;
  const quote = "publicPath" in tour ? tour : undefined;
  const path = "publicPath" in tour ? tour.publicPath : tour.path;
  const counts = quote ? getGuestCounts(quote) : undefined;
  const date = departureDate ? formatDateOnly(departureDate) : undefined;
  const href = departureId
    ? {
        pathname: path,
        query: {
          departureId,
          ...(counts ?? { adultCount: 1, childCount: 0, infantCount: 0 }),
        },
      }
    : path;

  function consult() {
    const message = date
      ? t("consultDeparture", { title, date })
      : t("consultTour", { title });

    onConsult?.(message, { slug, departureId, ...counts });
  }

  return (
    <section className="@container overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="grid grid-cols-[30%_minmax(0,1fr)] gap-3 p-3 @sm:grid-cols-[8.5rem_minmax(0,1fr)] @sm:gap-x-4">
        <TourCover slug={slug} />
        <div className="flex flex-col justify-center gap-1.5">
          <h4 className="leading-snug font-semibold text-primary @sm:text-base">
            {title}
          </h4>
          {date && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <time
                dateTime={departureDate}
                className="inline-flex items-center gap-1.5 tabular-nums"
              >
                <CalendarDays className="size-3.5" />
                {date}
              </time>
              {quote && (
                <span className="rounded bg-muted px-1.5 py-0.5 font-medium">
                  {quote.departureCode}
                </span>
              )}
            </div>
          )}
          {quote?.remainingSeats != null && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
              <Users className="size-3.5" />
              {group("availableSeats", { count: quote.remainingSeats })}
            </span>
          )}
          {"fromPriceVnd" in tour && tour.fromPriceVnd != null && (
            <p className="text-xs text-muted-foreground">
              {t.rich("from", {
                price: format.number(tour.fromPriceVnd, {
                  style: "currency",
                  currency: "VND",
                }),
                amount: (value) => (
                  <strong className="text-sm font-semibold whitespace-nowrap text-primary tabular-nums">
                    {value}
                  </strong>
                ),
              })}
            </p>
          )}
        </div>
        <div className="col-span-2 grid grid-cols-2 gap-2 @max-[16rem]:grid-cols-1 @sm:col-span-1">
          <Button
            type="button"
            disabled={!onConsult}
            onClick={consult}
            className="cursor-pointer gap-1 px-1"
          >
            <MessagesSquare />
            {t("consult")}
          </Button>
          <Link
            href={href}
            prefetch={false}
            onClick={onNavigate}
            className={buttonVariants({
              variant: "outline",
              className: "gap-1 px-1",
            })}
          >
            {t("details")}
            <ArrowUpRight />
          </Link>
        </div>
      </div>
      {children}
    </section>
  );
}
