"use client";

import { MAX_ONLINE_GUESTS } from "@/features/customer-bookings/booking-selection";
import { useState } from "react";
import { ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetHeader,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useMutation } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { DepartureSelectionFields } from "@/features/public-site/components/departure-selection-fields";
import { usePublicPortalContainer } from "@/features/public-site/components/public-experience";
import {
  GuestCountsSchema,
  getGuestCounts,
  getDepartureTotal,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import { useCart, useCartMerge } from "../cart.queries";
import type { PublicDepartureQuote } from "../cart.schema";
import { cartBookingTarget } from "../cart-checkout";
import { checkPrice } from "../guest-cart";
import { cartApi } from "../cart.api";
import { CartAction } from "./cart-action";

export function CartSheet() {
  const t = useTranslations("Cart");
  const portal = usePublicPortalContainer();
  const { cart, owner } = useCart();
  const merge = useCartMerge(owner);
  const [open, setOpen] = useState<boolean>();
  const duplicates = merge.data?.duplicates ?? [];
  const pending =
    merge.data?.pending.filter(
      (item) =>
        !cart.data?.some((saved) => saved.departureId === item.departureId),
    ) ?? [];
  const items = [...(cart.data ?? []), ...pending];
  const count = items.length;

  return (
    <Sheet
      open={
        open ?? Boolean(duplicates.length || pending.length || merge.isError)
      }
      onOpenChange={(value) => {
        setOpen(value);

        if (value) {
          void cart.refetch();
        }
      }}
    >
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("title")}
            className="relative"
          />
        }
      >
        <ShoppingCart />
        {count > 0 && (
          <span className="absolute right-0 top-0 rounded-full bg-primary px-1 text-xs text-primary-foreground">
            {count}
          </span>
        )}
      </SheetTrigger>
      {portal && (
        <SheetContent
          portalContainer={portal}
          className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>
          <div className="grid gap-4 px-4 pb-6">
            {merge.isError && (
              <Button variant="outline" onClick={() => merge.refetch()}>
                {t("mergeRetry")}
              </Button>
            )}
            {cart.isError && (
              <Button variant="outline" onClick={() => cart.refetch()}>
                {t("retry")}
              </Button>
            )}
            {cart.isSuccess && !count && <p>{t("empty")}</p>}
            {items.map((item) => (
              <CartRow
                key={JSON.stringify(item)}
                item={item}
                pending={pending.includes(item)}
                notice={
                  duplicates.includes(item.departureId)
                    ? t("duplicate")
                    : pending.includes(item)
                      ? t("pending")
                      : undefined
                }
                close={() => setOpen(false)}
              />
            ))}
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

export function CartRow({
  pending,
  item,
  notice,
  close,
}: {
  item: PublicDepartureQuote;
  notice?: string;
  pending?: boolean;
  close?: () => void;
}) {
  const t = useTranslations("Cart");
  const { remove } = useCart();
  const [counts, setCounts] = useState<Partial<GuestCounts>>(
    getGuestCounts(item),
  );
  const guests = GuestCountsSchema.safeParse(getGuestCounts(counts)).data;
  const departure = {
    ...item,
    id: item.departureId,
    code: item.departureCode,
    priceVnd: item.priceVnd!,
  };
  const amount = guests && getDepartureTotal(departure, guests);

  return (
    <article className="grid gap-3 rounded-xl border p-4">
      <Link
        href={item.publicPath}
        onClick={close}
        className="font-semibold hover:underline"
      >
        {item.title} · {item.departureCode}
      </Link>
      {notice && (
        <p role="status" className="rounded-lg bg-muted p-2">
          {notice}
        </p>
      )}
      <DepartureSelectionFields
        departures={[departure]}
        departure={departure}
        counts={counts}
        onCountsChange={setCounts}
        onDepartureChange={() => {}}
      />
      {guests &&
        amount !== undefined &&
        (!pending &&
        guests.adultCount === item.adultCount &&
        guests.childCount === item.childCount &&
        guests.infantCount === item.infantCount ? (
          <BookItem item={item} close={close} />
        ) : (
          <CartAction
            quote={{ ...item, ...guests, totalVnd: Number(amount) }}
          />
        ))}
      <Button
        type="button"
        variant="ghost"
        disabled={remove.isPending}
        onClick={() => remove.mutate(item.departureId)}
      >
        {t("remove")}
      </Button>
      {remove.isError && <p role="alert">{t("retry")}</p>}
    </article>
  );
}

function BookItem({
  item,
  close,
}: {
  item: PublicDepartureQuote;
  close?: () => void;
}) {
  const locale = useLocale();
  const t = useTranslations("Cart");
  const booking = useTranslations("publicSite.booking");
  const router = useRouter();
  const { owner } = useCart();
  const check = useMutation({
    mutationFn: () => cartApi.quote(locale, item.slug, item),
    onSuccess: (quote) => {
      if (checkPrice(item, quote) === "saved") {
        close?.();
        router.push(cartBookingTarget(quote, !owner));
      }
    },
  });
  const current = check.data;
  const issue = current?.issue;

  return (
    <>
      {check.isError && <p role="alert">{t("retry")}</p>}
      {issue && (
        <p role="status">
          {issue === "adultRequired"
            ? booking("invalidSelection")
            : booking(issue, { limit: MAX_ONLINE_GUESTS })}{" "}
          <Link className="underline" href={item.publicPath} onClick={close}>
            {t("other")}
          </Link>
        </p>
      )}
      {current && checkPrice(item, current) === "changed" ? (
        <CartAction quote={item} revised={current} />
      ) : (
        <Button
          type="button"
          disabled={check.isPending}
          onClick={() => check.mutate()}
        >
          {check.isPending ? t("checking") : booking("continue")}
        </Button>
      )}
    </>
  );
}
