import type { BookingSelection } from "@/features/customer-bookings/booking-selection";
import http from "@/lib/http";
import {
  type PublicDepartureQuote,
  CartMergeSchema,
  CartSchema,
  CartChoiceSchema,
  CartConfirmationSchema,
  PublicDepartureQuoteSchema,
} from "./cart.schema";

function cartChoice(locale: string, quote: PublicDepartureQuote) {
  return { locale, ...CartChoiceSchema.parse(quote) };
}

export const cartApi = {
  async merge(locale: string, quotes: PublicDepartureQuote[]) {
    const items = quotes.map((quote) => cartChoice(locale, quote));
    const { payload } = await http.put("/account/cart/merge", { items });

    return CartMergeSchema.parse(payload).results;
  },

  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated("/account/cart", {
      signal,
    });

    return CartSchema.parse(payload).items;
  },

  async save(locale: string, quote: PublicDepartureQuote) {
    const { payload } = await http.put(
      "/account/cart",
      cartChoice(locale, quote),
    );

    return CartConfirmationSchema.parse(payload);
  },

  async remove(departureId: string) {
    await http.delete("/account/cart/" + encodeURIComponent(departureId));
  },

  async quote(
    locale: string,
    slug: string,
    { departureId, adultCount, childCount, infantCount }: BookingSelection,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({
      locale,
      departureId,
      adultCount: String(adultCount),
      childCount: String(childCount),
      infantCount: String(infantCount),
    });
    const { payload } = await http.get(
      `/public/tours/${encodeURIComponent(slug)}/quote?${params}`,
      { signal },
    );

    return PublicDepartureQuoteSchema.parse(payload);
  },
};
