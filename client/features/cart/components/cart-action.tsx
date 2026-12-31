"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { MAX_ONLINE_GUESTS } from "@/features/customer-bookings/booking-selection";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { useCart } from "../cart.queries";
import type { PublicDepartureQuote } from "../cart.schema";

type CartActionProps = {
  quote: PublicDepartureQuote;
  revised?: PublicDepartureQuote;
};

export function CartAction({ quote, revised }: CartActionProps) {
  if (quote.issue || quote.totalVnd === undefined) {
    return null;
  }

  return (
    <ConfirmItem
      key={JSON.stringify([quote, revised])}
      quote={quote}
      revised={revised}
    />
  );
}

function ConfirmItem({ quote, revised }: CartActionProps) {
  const t = useTranslations("Cart");
  const booking = useTranslations("publicSite.booking");
  const group = useTranslations("publicSite.departureQuote");
  const format = useFormatter();
  const { cart, save } = useCart();
  const update = cart.data?.some(
    (item) => item.departureId === quote.departureId,
  );
  const result = save.data;
  const current = result?.quote;
  const issue = current?.issue;
  const changed =
    result?.status === "changed" ? current : result ? undefined : revised;

  return (
    <div className="grid gap-2 text-sm">
      <div role="status">
        {changed && (
          <div className="grid gap-1 rounded-lg border p-3">
            <p>{t("changed")}</p>
            <strong>
              {changed.departureCode} · {formatDateOnly(changed.departureDate)}
            </strong>
            {(["adultCount", "childCount", "infantCount"] as const).map(
              (name, i) => {
                const price = [
                  changed.priceVnd,
                  changed.childPriceVnd,
                  changed.infantPriceVnd,
                ][i];

                return (
                  changed[name] > 0 &&
                  price !== undefined && (
                    <span key={name}>
                      {group(name)} · {changed[name]} ×{" "}
                      {format.number(price, vndFormatOptions)}
                    </span>
                  )
                );
              },
            )}
            <strong>
              {group("estimate")} ·{" "}
              {format.number(changed.totalVnd!, vndFormatOptions)}
            </strong>
          </div>
        )}
        {issue && (
          <p>
            {issue === "adultRequired"
              ? group(issue)
              : booking(issue, { limit: MAX_ONLINE_GUESTS })}{" "}
            <Link className="underline" href={quote.publicPath}>
              {t("other")}
            </Link>
          </p>
        )}
        {result?.status === "saved" && <p>{t("saved")}</p>}
        {(cart.isError || save.isError) && <p>{t("retry")}</p>}
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={cart.isPending || save.isPending}
        onClick={() => save.mutate(changed ?? quote)}
      >
        {t(
          save.isPending
            ? "checking"
            : changed
              ? "check"
              : update
                ? "update"
                : "add",
        )}
      </Button>
    </div>
  );
}
