import {
  checkPrice,
  mergeGuestCart,
  readGuestCart,
  saveGuestItem,
  removeGuestItem,
  guestCartKey,
} from "./guest-cart";
import { useGetSession } from "@/features/auth/auth.queries";
import type { PublicDepartureQuote } from "./cart.schema";
import {
  skipToken,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import type { BookingSelection } from "@/features/customer-bookings/booking-selection";
import { cartApi } from "./cart.api";

export function useDepartureQuote(slug: string, selection?: BookingSelection) {
  const locale = useLocale();

  return useQuery({
    queryKey: ["departureQuote", locale, slug, selection],
    queryFn: selection
      ? ({ signal }) => cartApi.quote(locale, slug, selection, signal)
      : skipToken,
    staleTime: 0,
    retry: false,
  });
}

export function useCartCheckout(
  item: PublicDepartureQuote,
  onReady: (quote: PublicDepartureQuote) => void,
) {
  const locale = useLocale();

  return useMutation({
    mutationFn: async () => {
      const quote = await cartApi.quote(locale, item.slug, item);

      return { quote, status: checkPrice(item, quote) };
    },
    onSuccess: ({ quote, status }) => {
      if (status === "saved") {
        onReady(quote);
      }
    },
  });
}

export function useCartMerge(owner?: string) {
  const locale = useLocale();
  const client = useQueryClient();

  return useQuery({
    queryKey: ["cartMerge", owner],
    queryFn: owner
      ? async () => {
          const result = await mergeGuestCart(localStorage, (items) =>
            cartApi.merge(locale, items),
          );

          await client.invalidateQueries({ queryKey: ["cart", owner] });

          return result;
        }
      : skipToken,
    staleTime: Infinity,
    retry: false,
    gcTime: 0,
  });
}

export function useCart() {
  const locale = useLocale();
  const client = useQueryClient();
  const session = useGetSession();
  const owner = session.data?.user.userId;
  const queryKey = owner ? ["cart", owner] : [guestCartKey];
  const cart = useQuery({
    queryKey,
    queryFn: session.isSuccess
      ? ({ signal }) =>
          owner ? cartApi.list(signal) : readGuestCart(localStorage)
      : skipToken,
    gcTime: 0,
    retry: false,
    staleTime: 0,
  });
  const refresh = () => client.invalidateQueries({ queryKey });
  const discardPending = (id: string) => {
    removeGuestItem(localStorage, id);
    client.setQueryData<Awaited<ReturnType<typeof mergeGuestCart>>>(
      ["cartMerge", owner],
      (state) =>
        state && {
          ...state,
          pending: state.pending.filter((item) => item.departureId !== id),
        },
    );
  };
  const save = useMutation({
    mutationFn: (quote: PublicDepartureQuote) =>
      owner
        ? cartApi.save(locale, quote)
        : saveGuestItem(localStorage, quote, (item) =>
            cartApi.quote(locale, item.slug, item),
          ),
    onSuccess: (result) => {
      if (owner && result.status === "saved") {
        discardPending(result.quote.departureId);
      }

      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (owner && cart.data?.some((item) => item.departureId === id)) {
        await cartApi.remove(id);
      } else {
        discardPending(id);
      }
    },
    onSuccess: refresh,
  });

  return { cart, save, remove, owner };
}
