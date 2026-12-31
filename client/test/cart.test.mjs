import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { RetreatDepartureQuote } =
  await import("../features/public-site/components/retreat-departure-quote.tsx");

const selection = {
  departureId: "fd5bfd26-b331-4b5b-a396-b969e3fd65da",
  adultCount: 2,
  childCount: 0,
  infantCount: 1,
};
const quote = {
  ...selection,
  slug: "trip",
  title: "Tour",
  publicPath: "/retreats/tour-2",
  departureCode: "KH-12",
  departureDate: "2099-01-12",
  priceVnd: 1500000,
  infantPriceVnd: 0,
  remainingSeats: 3,
  totalVnd: 3000000,
};

test("the tour shows current seats, adult fare, free infant and total from Booking", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["departureQuote", locale, quote.slug, selection],
      quote,
    );
    const html = renderOverview(
      RetreatDepartureQuote,
      {
        slug: quote.slug,
        departures: [
          {
            id: selection.departureId,
            code: "KH-12",
            departureDate: quote.departureDate,
            priceVnd: 9870000,
            remainingSeats: 1,
          },
        ],
        booking: {
          path: quote.publicPath + "/book",
          today: "2099-01-01",
          selection,
        },
      },
      { locale, queryClient },
    );

    assert.match(html, /3[.,]000[.,]000/);
    assert.match(html, /1[.,]500[.,]000/);
    assert.match(html, /Miễn phí|Free/i);
    assert.match(html, /Thêm vào giỏ|Add to cart/i);
    assert.doesNotMatch(html, /9[.,]870[.,]000/);
  }
});

const { saveGuestItem, readGuestCart, removeGuestItem } =
  await import("../features/cart/guest-cart.ts");

test("a guest confirms each departure once and can edit and remove it independently", async () => {
  const storage = new Map();
  const store = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      storage.set(key, value);
    },
  };
  const second = {
    ...quote,
    departureId: "fd5bfd26-b331-4b5b-a396-b969e3fd65db",
    departureCode: "KH-13",
  };
  const revised = { ...quote, adultCount: 1, totalVnd: 1500000 };
  const current = async (input) => input;
  assert.deepEqual(readGuestCart(store), []);

  for (const item of [quote, second, quote, revised]) {
    await saveGuestItem(store, item, current);
  }

  assert.deepEqual(readGuestCart(store), [revised, second]);
  removeGuestItem(store, revised.departureId);
  assert.deepEqual(readGuestCart(store), [second]);
});
test("a failed check or price change leaves the last confirmed item intact", async () => {
  const storage = new Map();
  const store = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      storage.set(key, value);
    },
  };
  const changed = { ...quote, priceVnd: 2000000, totalVnd: 4000000 };
  await saveGuestItem(store, quote, async () => quote);
  assert.equal(
    (await saveGuestItem(store, quote, async () => changed)).status,
    "changed",
  );
  assert.equal(
    (
      await saveGuestItem(store, quote, async () => ({
        ...quote,
        remainingSeats: 2,
        issue: "notEnoughSeats",
        totalVnd: undefined,
      }))
    ).status,
    "unavailable",
  );
  await assert.rejects(
    saveGuestItem(store, quote, async () => {
      throw new Error("offline");
    }),
  );
  assert.deepEqual(readGuestCart(store), [quote]);
  await saveGuestItem(store, changed, async () => changed);
  assert.deepEqual(readGuestCart(store), [changed]);
});

test("the cart action only reflects the signed in customer's choices", async () => {
  const { CartAction } =
    await import("../features/cart/components/cart-action.tsx");
  const queryClient = new QueryClient();
  queryClient.setQueryData(["cart", "a"], [quote]);

  for (const [userId, label] of [
    ["a", "Cập nhật giỏ"],
    ["b", "Thêm vào giỏ"],
  ]) {
    queryClient.setQueryData(["auth", "session"], { user: { userId } });
    const html = renderOverview(CartAction, { quote }, { queryClient });

    assert.ok(html.includes(label), html);
  }
});
test("sign-in consumes only merged choices and reports account duplicates and pending confirmations", async () => {
  const { mergeGuestCart } = await import("../features/cart/guest-cart.ts");
  const storage = new Map();
  const store = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      storage.set(key, value);
    },
  };
  const other = {
    ...quote,
    departureId: "fd5bfd26-b331-4b5b-a396-b969e3fd65db",
    departureCode: "KH-13",
  };
  const changed = { ...other, totalVnd: 4000000, priceVnd: 2000000 };
  const account = { ...quote, adultCount: 1, totalVnd: 1500000 };

  for (const item of [quote, other]) {
    await saveGuestItem(store, item, async (input) => input);
  }

  const report = await mergeGuestCart(store, async (items) => {
    assert.deepEqual(items, [quote, other]);

    return [
      { status: "duplicate", quote: account },
      { status: "changed", quote: changed },
    ];
  });

  assert.deepEqual(report.duplicates, [account.departureId]);
  assert.deepEqual(report.pending, [other]);
  assert.deepEqual(readGuestCart(store), [other]);
});
test("booking from the cart preserves a single selection through login and checks the merged account counts", async () => {
  const { cartBookingTarget, resumeCartSelection } =
    await import("../features/cart/cart-checkout.ts");
  const { signedInPath } = await import("../features/auth/route-access.ts");
  const guest = cartBookingTarget(quote, true);
  const next = "/vi" + guest.pathname + "?" + new URLSearchParams(guest.query);

  assert.equal(guest.pathname, "/retreats/tour-2/book");
  assert.deepEqual(guest.query, { ...selection, cart: "1" });
  assert.equal(signedInPath([], "vi", next), next.slice(3));
  assert.deepEqual(cartBookingTarget(quote, false).query, selection);
  assert.equal(resumeCartSelection(selection, quote, quote, []), "ready");
  assert.equal(
    resumeCartSelection(selection, quote, quote, [selection.departureId]),
    "review",
  );
  assert.equal(
    resumeCartSelection(
      selection,
      { ...quote, adultCount: 1, childCount: 1 },
      quote,
      [],
    ),
    "review",
  );
  assert.equal(
    resumeCartSelection(selection, quote, { ...quote, totalVnd: 4000000 }, []),
    "review",
  );
  assert.equal(
    resumeCartSelection(selection, quote, { ...quote, issue: "soldOut" }, []),
    "review",
  );
});
