import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  MessagesSquare,
  Users,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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

function TourCover({ slug, position }: { slug: string; position?: number }) {
  const locale = useLocale() as TourLocale;
  const { data } = usePublicTours(locale);
  const image = data?.find((item) => item.slug === slug)?.image;
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative grid aspect-square w-full place-items-center self-start overflow-hidden rounded-xl bg-accent @min-[19rem]:row-span-2 @min-[19rem]:aspect-[5/6] @min-[19rem]:self-center @min-[30rem]:row-span-1 @min-[30rem]:aspect-[5/4]">
      <SiteMark className="size-8 text-primary/40" />
      {image && !failed && (
        <PublicImage
          src={image}
          alt=""
          decorative
          sizes="104px"
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
      {position != null && (
        <span
          aria-hidden="true"
          className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-md bg-card/95 text-xs font-semibold text-primary tabular-nums shadow-xs"
        >
          {position}
        </span>
      )}
    </div>
  );
}

export function TourCard({
  tour,
  position,
  onConsult,
  onNavigate,
  children,
}: TourActions & { tour: CardTour; position?: number; children?: ReactNode }) {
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
    <section
      className={cn(
        "@container",
        quote && "overflow-hidden rounded-2xl border border-primary/10 bg-card",
      )}
    >
      <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-3 @min-[19rem]:grid-cols-[5.25rem_minmax(0,1fr)] @min-[30rem]:grid-cols-[6.5rem_minmax(0,1fr)_auto] @min-[30rem]:gap-x-4">
        <TourCover slug={slug} position={position} />
        <div className="min-w-0 space-y-1 leading-5">
          <h4 className="text-sm leading-snug font-semibold text-foreground wrap-anywhere @min-[30rem]:text-[0.9375rem]">
            {title}
          </h4>
          {date && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <time
                dateTime={departureDate}
                className="inline-flex items-center gap-1.5 tabular-nums"
              >
                <CalendarDays className="size-3.5" aria-hidden="true" />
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
            <p className="text-xs leading-5 text-muted-foreground">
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
        <div className="col-span-2 flex flex-wrap items-center gap-1.5 @min-[19rem]:col-span-1 @min-[30rem]:flex-col @min-[30rem]:gap-0.5">
          <Button
            type="button"
            disabled={!onConsult}
            onClick={consult}
            size="sm"
            variant="ghost"
            className="h-8 cursor-pointer gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground pointer-coarse:h-9"
          >
            <MessagesSquare aria-hidden="true" className="size-3.5" />
            {t("consult")}
          </Button>
          <Link
            href={href}
            prefetch={false}
            onClick={onNavigate}
            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-muted/60 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9"
          >
            {t("details")}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>
      {children}
    </section>
  );
}
