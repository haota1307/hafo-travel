"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import type { BookingSelection } from "@/features/customer-bookings/booking-selection";
import { cartBookingTarget, resumeCartSelection } from "../cart-checkout";
import { useCart, useCartMerge, useDepartureQuote } from "../cart.queries";
import { CartRow } from "./cart-sheet";

export function CartResume({
  selection,
  slug,
}: {
  selection: BookingSelection;
  slug: string;
}) {
  const { cart, owner } = useCart();
  const merge = useCartMerge(owner);
  const live = useDepartureQuote(slug, selection);
  const t = useTranslations("Cart");
  const booking = useTranslations("publicSite.booking");
  const router = useRouter();
  const item = cart.data?.find(
    (row) => row.departureId === selection.departureId,
  );
  const pending = merge.data?.pending.find(
    (row) => row.departureId === selection.departureId,
  );
  const current = item ?? pending;
  const ready =
    merge.data &&
    item &&
    live.data &&
    !live.isError &&
    !live.isFetching &&
    resumeCartSelection(selection, item, live.data, merge.data.duplicates) ===
      "ready";

  useEffect(() => {
    if (ready && live.data) {
      router.replace(cartBookingTarget(live.data, false));
    }
  }, [ready, live.data, router]);

  return (
    <section className="mx-auto grid max-w-md gap-3 px-4 py-16">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      {merge.isError || live.isError || cart.isError ? (
        <Button
          onClick={() => {
            void merge.refetch();
            void live.refetch();
            void cart.refetch();
          }}
        >
          {t("retry")}
        </Button>
      ) : merge.isPending || cart.isPending || live.isPending || ready ? (
        <p role="status">{booking("loading")}</p>
      ) : current ? (
        <CartRow
          key={JSON.stringify(current)}
          item={current}
          pending={!item}
          notice={
            merge.data.duplicates.includes(current.departureId)
              ? t("duplicate")
              : t("pending")
          }
        />
      ) : (
        <p>{booking("unavailableDeparture")}</p>
      )}
    </section>
  );
}
