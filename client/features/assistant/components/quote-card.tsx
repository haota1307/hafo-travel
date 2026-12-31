import { useFormatter, useTranslations } from "next-intl";
import { CartAction } from "@/features/cart/components/cart-action";
import type { PublicDepartureQuote } from "@/features/cart/cart.schema";
import { guestCountFields } from "@/features/departures/departure-selection";
import { vndFormatOptions } from "@/lib/utils";
import { TourCard, type TourActions } from "./tour-card";

export function QuoteCard({
  quote,
  onNavigate,
  onConsult,
}: TourActions & { quote: PublicDepartureQuote }) {
  const t = useTranslations("publicSite.departureQuote");
  const format = useFormatter();

  if (quote.issue || quote.totalVnd == null) {
    return null;
  }

  const prices = [quote.priceVnd, quote.childPriceVnd, quote.infantPriceVnd];

  return (
    <TourCard tour={quote} onNavigate={onNavigate} onConsult={onConsult}>
      <div className="border-t px-3 pb-3 @sm:px-4">
        <dl className="space-y-1.5 py-3 text-sm text-muted-foreground">
          {guestCountFields.map((name, index) => {
            const price = prices[index];

            return quote[name] > 0 && price != null ? (
              <div
                key={name}
                className="flex flex-wrap justify-between gap-x-2"
              >
                <dt>{t(name)}</dt>
                <dd className="ml-auto text-foreground tabular-nums">
                  {quote[name]} × {format.number(price, vndFormatOptions)}
                </dd>
              </div>
            ) : null;
          })}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 border-t border-dashed pt-3 font-semibold text-primary">
            <dt>{t("estimate")}</dt>
            <dd className="ml-auto text-base tabular-nums">
              {format.number(quote.totalVnd, vndFormatOptions)}
            </dd>
          </div>
        </dl>
        <CartAction quote={quote} />
      </div>
    </TourCard>
  );
}
