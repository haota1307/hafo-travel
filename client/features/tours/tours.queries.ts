"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toursApi } from "./tours.api";
import type {
  CreateTourInput,
  UpdateGuestAgeRules,
  PublicReviewFilters,
  TourDetail,
  TourListParams,
  TourLocale,
  TourPage,
} from "./tours.schema";

export type TourReader = { actorId: string; roleId: string };

const keys = {
  lists: (reader: TourReader) => ["tours", reader, "list"] as const,
  details: (reader: TourReader, id: string) =>
    ["tours", reader, "detail", id] as const,
  public: ["tours", "public"] as const,
};

export function useTourAgePolicies(reader: TourReader, enabled: boolean) {
  return useQuery({
    queryKey: ["agePolicies", reader, "tours"],
    queryFn: ({ signal }) => toursApi.agePolicies(signal),
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useTourDestinations(reader: TourReader) {
  return useQuery({
    queryKey: ["destinations", reader, "tours"],
    queryFn: ({ signal }) => toursApi.destinations(signal),
  });
}

export function useTours(
  reader: TourReader,
  params: TourListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...keys.lists(reader), params],
    queryFn: ({ signal }) => toursApi.list(params, signal),
    enabled,
  });
}

export function useTour(
  reader: TourReader,
  id: string,
  locale: TourLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...keys.details(reader, id), locale],
    queryFn: ({ signal }) => toursApi.detail(id, locale, signal),
    enabled,
  });
}

export function usePublicTourReviews(
  slug: string,
  locale: string,
  filters: PublicReviewFilters,
) {
  return useInfiniteQuery({
    queryKey: [...keys.public, "reviews", slug, locale, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) =>
      toursApi.publicReviews(slug, locale, filters, pageParam, signal),
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0,
  });
}

export function usePublicTourSearchOptions(
  locale: string,
  q = "",
  enabled = true,
) {
  return useQuery({
    queryKey: [...keys.public, "options", locale, q],
    queryFn: ({ signal }) => toursApi.publicSearchOptions(locale, q, signal),
    enabled,
  });
}

export function usePublicTours(locale: TourLocale, enabled = true) {
  return useQuery({
    queryKey: [...keys.public, locale],
    queryFn: ({ signal }) => toursApi.publicList(locale, signal),
    enabled,
  });
}

export function usePublicTour(
  slug: string | undefined,
  locale: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...keys.public, "detail", slug, locale],
    queryFn: ({ signal }) => toursApi.publicDetail(slug ?? "", locale, signal),
    enabled: Boolean(slug) && enabled,
  });
}

export function useCreateTour(reader: TourReader) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (input: CreateTourInput) =>
      toursApi.create(input, reader.actorId),
    retry: false,
    onSuccess: (detail) => {
      void queryClient.invalidateQueries({ queryKey: keys.lists(reader) });
      void queryClient.invalidateQueries({
        queryKey: keys.details(reader, detail.tour.id),
      });
    },
  });

  return {
    ...mutation,
    discardKey: () => toursApi.resetCreate(reader.actorId),
  };
}

export function useDeleteTours(reader: TourReader) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: toursApi.deleteMany,
    onSuccess: (_result, ids) => {
      for (const id of ids) {
        queryClient.removeQueries({ queryKey: keys.details(reader, id) });
      }

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.lists(reader) }),
        queryClient.invalidateQueries({ queryKey: keys.public }),
        queryClient.invalidateQueries({ queryKey: ["departures"] }),
      ]);
    },
  });
}

export function useWriteTour(reader: TourReader, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      locale,
      version,
      page,
      publish,
    }: {
      locale: TourLocale;
      version: number;
      page: TourPage;
      publish: boolean;
    }) => toursApi.write(id, locale, version, page, publish),
    onSuccess: async (detail, { publish, locale }) => {
      await queryClient.cancelQueries({
        queryKey: [...keys.details(reader, id), locale],
        exact: true,
      });

      queryClient.setQueryData<TourDetail>(
        [...keys.details(reader, id), locale],
        (current) =>
          current
            ? {
                ...detail,
                guestAgeRules: current.guestAgeRules,
                agePolicySource: current.agePolicySource,
              }
            : detail,
      );
      void queryClient.invalidateQueries({
        queryKey: [...keys.details(reader, id), locale === "vi" ? "en" : "vi"],
      });

      void queryClient.invalidateQueries({ queryKey: keys.lists(reader) });

      if (publish) {
        void queryClient.invalidateQueries({ queryKey: keys.public });
      }
    },
  });
}

export function useUpdateGuestAgeRules(reader: TourReader, id: string) {
  const queryClient = useQueryClient();
  const queryKey = keys.details(reader, id);

  return useMutation({
    mutationFn: (rules: UpdateGuestAgeRules) =>
      toursApi.updateGuestAgeRules(id, rules),
    onSuccess: async (rules) => {
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueriesData<TourDetail>(
        { queryKey },
        (current) =>
          current && {
            ...current,
            guestAgeRules: rules.guestAgeRules,
            agePolicySource: rules.agePolicySource,
          },
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: keys.public }),
      ]);
    },
  });
}
