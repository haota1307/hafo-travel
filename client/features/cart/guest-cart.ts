import {
  CartItemSchema,
  type CartMerge,
  type PublicDepartureQuote,
} from "./cart.schema";

type CartStore = Pick<Storage, "getItem" | "setItem">;

export const guestCartKey = "guest-cart";

export function readGuestCart(store: CartStore): PublicDepartureQuote[] {
  const raw = store.getItem(guestCartKey);

  if (!raw) {
    return [];
  }

  try {
    return CartItemSchema.array().parse(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function removeGuestItem(store: CartStore, id: string) {
  const items = readGuestCart(store).filter((item) => item.departureId !== id);

  store.setItem(guestCartKey, JSON.stringify(items));
}

export function checkPrice(
  expected: PublicDepartureQuote,
  quote: PublicDepartureQuote,
) {
  if (quote.issue || quote.totalVnd === undefined) {
    return "unavailable";
  }
  if (
    quote.departureId !== expected.departureId ||
    quote.departureDate !== expected.departureDate ||
    quote.totalVnd !== expected.totalVnd ||
    quote.priceVnd !== expected.priceVnd ||
    (quote.childCount > 0 && quote.childPriceVnd !== expected.childPriceVnd) ||
    (quote.infantCount > 0 && quote.infantPriceVnd !== expected.infantPriceVnd)
  ) {
    return "changed";
  }

  return "saved";
}

export async function saveGuestItem(
  store: CartStore,
  expected: PublicDepartureQuote,
  check: (item: PublicDepartureQuote) => Promise<PublicDepartureQuote>,
) {
  const quote = await check(expected);
  const status = checkPrice(expected, quote);

  if (status !== "saved") {
    return { status, quote };
  }

  const items = readGuestCart(store);
  const index = items.findIndex(
    (item) => item.departureId === quote.departureId,
  );

  if (index >= 0) {
    items[index] = quote;
  } else {
    items.push(quote);
  }

  store.setItem(guestCartKey, JSON.stringify(items));

  return { quote, status: "saved" as const };
}

export async function mergeGuestCart(
  store: CartStore,
  merge: (items: PublicDepartureQuote[]) => Promise<CartMerge["results"]>,
) {
  const items = readGuestCart(store);
  const duplicates: string[] = [];
  const results = items.length ? await merge(items) : [];
  const confirmed = new Set<string>();

  for (const [index, result] of results.entries()) {
    const item = items[index];

    if (
      (result.status === "saved" || result.status === "duplicate") &&
      item?.departureId === result.quote?.departureId
    ) {
      confirmed.add(JSON.stringify(item));

      if (result.status === "duplicate") {
        duplicates.push(item.departureId);
      }
    }
  }

  const pending = readGuestCart(store).filter(
    (item) => !confirmed.has(JSON.stringify(item)),
  );

  if (confirmed.size) {
    store.setItem(guestCartKey, JSON.stringify(pending));
  }

  return { duplicates, pending };
}
