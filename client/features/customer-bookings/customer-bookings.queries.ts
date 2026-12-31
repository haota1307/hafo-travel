import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { mediaApiRequest } from "@/features/media/media.api";
import { useEffect, useRef, useState } from "react";
import { HttpError } from "@/lib/http";
import { customerBookingsApi } from "./customer-bookings.api";
import { isBookingPaymentInProgress } from "./customer-bookings.schema";
import type {
  CreateCustomerBooking,
  CustomerBookingCancellationReason,
  CustomerBookingDetail,
  TourReviewInput,
  CustomerDepartureChangeOption,
  CustomerBookingEdit,
  CustomerBookingPayment,
  CustomerBookingPaymentAction,
  CustomerBookingPaymentChoice,
} from "./customer-bookings.schema";

export const customerBookingsQueryKeys = {
  list: (userId: string, locale: string) =>
    ["customer-bookings", userId, locale] as const,
  detail: (userId: string, locale: string, id: string) =>
    ["customer-bookings", userId, locale, id] as const,
  departureOptions: (userId: string, locale: string, id: string) =>
    ["customer-booking-departure-options", userId, locale, id] as const,
  currentPayment: (userId: string, locale: string, id: string) =>
    ["customer-booking-payment-current", userId, locale, id] as const,
  payment: (
    userId: string,
    locale: string,
    bookingId: string,
    paymentId: string,
  ) =>
    ["customer-booking-payment", userId, locale, bookingId, paymentId] as const,
};

export function useCustomerBookings(userId: string, enabled = true) {
  const locale = useLocale();

  return useQuery({
    enabled,
    queryKey: customerBookingsQueryKeys.list(userId, locale),
    queryFn: ({ signal }) => customerBookingsApi.list(locale, signal),
  });
}

export function useCustomerBooking(userId: string, id: string) {
  const locale = useLocale();

  return useQuery({
    queryKey: customerBookingsQueryKeys.detail(userId, locale, id),
    queryFn: ({ signal }) => customerBookingsApi.detail(id, locale, signal),
    refetchInterval: ({ state }) =>
      state.data?.customerRequest?.status === "pending" ? 15000 : false,
  });
}

export function useTourReviewMutation(userId: string, id: string) {
  const uploaded = useRef(new WeakMap<File, string>());
  const locale = useLocale();
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (
      action:
        | {
            mode: "create" | "edit";
            input: TourReviewInput;
            photos: (File | string)[];
          }
        | { mode: "delete" },
    ) => {
      if (action.mode === "delete") {
        await customerBookingsApi.deleteReview(id, locale);

        return null;
      }

      const mediaIds = [];

      for (const photo of action.photos) {
        if (typeof photo === "string") {
          mediaIds.push(photo);
          continue;
        }

        const mediaId =
          uploaded.current.get(photo) ??
          (await mediaApiRequest.uploadReviewPhoto(photo));
        uploaded.current.set(photo, mediaId);
        mediaIds.push(mediaId);
      }

      return customerBookingsApi.saveReview(
        id,
        locale,
        { ...action.input, mediaIds },
        action.mode,
      );
    },
    onSuccess: (review) => {
      client.setQueryData<CustomerBookingDetail>(
        customerBookingsQueryKeys.detail(userId, locale, id),
        (booking) => booking && { ...booking, canReview: false, review },
      );

      return Promise.all([
        client.invalidateQueries({ queryKey: ["customer-bookings", userId] }),
        client.invalidateQueries({ queryKey: ["tours", "public"] }),
      ]);
    },
  });
}

export function useCreateCustomerBookingPayment(
  bookingId: string,
  userId: string,
) {
  const locale = useLocale();

  return useMutation({
    mutationFn: (choice: CustomerBookingPaymentChoice) =>
      customerBookingsApi.createPayment(bookingId, choice, locale, userId),
  });
}

export function useCustomerBookingPayment(
  initialPayment: CustomerBookingPayment,
  userId: string,
) {
  const locale = useLocale();
  const { booking, payment } = initialPayment;
  const eventsUrl = customerBookingsApi.paymentEventsUrl(
    booking.id,
    payment.id,
    locale,
  );
  const [connectedUrl, setConnectedUrl] = useState<string | null>(null);

  const status = useQuery({
    queryKey: customerBookingsQueryKeys.payment(
      userId,
      locale,
      booking.id,
      payment.id,
    ),
    queryFn: ({ signal }) =>
      customerBookingsApi.payment(booking.id, payment.id, locale, signal),
    initialData: initialPayment,
    staleTime: 5000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: ({ state }) =>
      isBookingPaymentInProgress(state.data?.payment.status) &&
      (connectedUrl !== eventsUrl || state.status === "error")
        ? 5000
        : false,
  });
  const { refetch } = status;
  const ongoing = isBookingPaymentInProgress(status.data.payment.status);

  useEffect(() => {
    if (!ongoing || typeof EventSource === "undefined") {
      return;
    }

    let connection: EventSource;
    let reconnect: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      connection = new EventSource(eventsUrl);
      connection.addEventListener("ready", () => {
        setConnectedUrl(eventsUrl);
        void refetch();
      });
      connection.addEventListener("payment-updated", () => void refetch());
      connection.addEventListener("unavailable", () => setConnectedUrl(null));
      connection.onerror = () => {
        setConnectedUrl(null);

        if (connection.readyState === EventSource.CLOSED) {
          reconnect = setTimeout(connect, 10_000);
        }
      };
    }

    connect();

    return () => {
      connection.close();
      clearTimeout(reconnect);
    };
  }, [eventsUrl, ongoing, refetch]);

  return status;
}

export function useCurrentCustomerBookingPayment(userId: string, id: string) {
  const locale = useLocale();

  return useQuery({
    queryKey: customerBookingsQueryKeys.currentPayment(userId, locale, id),
    queryFn: ({ signal }) =>
      customerBookingsApi.currentPayment(id, locale, signal),
    refetchInterval: ({ state }) =>
      state.data?.paymentCreating || state.data?.paymentNotice ? 2000 : false,
  });
}

export function useRetryCheckout(userId: string, id: string) {
  const locale = useLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => customerBookingsApi.retryCheckout(id, locale, userId),
    retry: false,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: customerBookingsQueryKeys.currentPayment(userId, locale, id),
      }),
  });
}

export function useUpdateCustomerBookingPayment(userId: string, id: string) {
  const locale = useLocale();

  return useMutation({
    mutationFn: ({
      paymentId,
      action,
    }: {
      paymentId: string;
      action: CustomerBookingPaymentAction;
    }) =>
      customerBookingsApi.updatePayment(id, paymentId, action, locale, userId),
  });
}

export function useCancelCustomerBooking(userId: string, id: string) {
  const locale = useLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reason: CustomerBookingCancellationReason) =>
      customerBookingsApi.cancel(id, reason, locale),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["customer-bookings", userId],
      }),
  });
}

export function useCustomerDepartureChangeOptions(
  userId: string,
  id: string,
  enabled: boolean,
) {
  const locale = useLocale();

  return useQuery({
    queryKey: customerBookingsQueryKeys.departureOptions(userId, locale, id),
    queryFn: ({ signal }) =>
      customerBookingsApi.departureChangeOptions(id, locale, signal),
    enabled,
  });
}

export function useCustomerBookingRequest(userId: string, id: string) {
  const locale = useLocale();
  const client = useQueryClient();
  const detailKey = customerBookingsQueryKeys.detail(userId, locale, id);

  function refresh() {
    void client.invalidateQueries({ queryKey: ["customer-bookings", userId] });
    void client.invalidateQueries({
      queryKey: customerBookingsQueryKeys.departureOptions(userId, locale, id),
    });
    void client.invalidateQueries({
      queryKey: ["customer-booking-payment-current", userId],
    });
    void client.invalidateQueries({
      queryKey: ["customer-booking-payment", userId],
    });
  }

  return useMutation({
    mutationFn: (
      input:
        | { reason: CustomerBookingCancellationReason }
        | { requestId: string }
        | CustomerDepartureChangeOption,
    ) => {
      if ("reason" in input) {
        return customerBookingsApi.requestCancellation(
          id,
          input.reason,
          locale,
        );
      }
      if ("requestId" in input) {
        return customerBookingsApi.withdrawRequest(id, input.requestId, locale);
      }

      return customerBookingsApi.requestDepartureChange(id, input, locale);
    },
    onSuccess: (detail) => {
      client.setQueryData(detailKey, detail);
      refresh();
    },
    onError: (error) => {
      if (error instanceof HttpError && [404, 409].includes(error.status)) {
        refresh();
      }
    },
  });
}

export function useCreateCustomerBooking(userId: string) {
  const locale = useLocale();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCustomerBooking) =>
      customerBookingsApi.create(input, locale, userId),
    onSuccess: ({ outcome }) => {
      if (outcome === "created") {
        void queryClient.invalidateQueries({ queryKey: ["cart", userId] });
      }
      if (outcome === "created" || outcome === "reopened") {
        void queryClient.invalidateQueries({
          queryKey: ["customer-bookings", userId],
        });
      }
    },
  });
}

export function useUpdateCustomerBooking(userId: string, id: string) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const queryKey = customerBookingsQueryKeys.detail(userId, locale, id);

  return useMutation({
    mutationFn: (edit: CustomerBookingEdit) =>
      customerBookingsApi.update(id, locale, edit),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKey, detail);
      void queryClient.invalidateQueries({
        queryKey: ["customer-bookings", userId],
      });
    },
    onError: (error) => {
      if (error instanceof HttpError && [404, 409].includes(error.status)) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
