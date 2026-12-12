"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { departuresApiRequest } from "./departures.api";
import type {
  DepartureListInput,
  UpdateDepartureStatus,
  WriteDeparture,
} from "./departures.schema";

export type DepartureReader = { actorId: string; roleId: string };

const departureQueryKeys = {
  lists: (reader: DepartureReader | null) =>
    ["departures", reader, "list"] as const,
  details: (reader: DepartureReader) =>
    ["departures", reader, "detail"] as const,
  tours: (reader: DepartureReader, locale: string) =>
    ["departures", reader, "tours", locale] as const,
};

export function useDepartures(
  reader: DepartureReader | null,
  input: DepartureListInput,
  enabled = true,
) {
  return useQuery({
    queryKey: [...departureQueryKeys.lists(reader), input],
    queryFn: ({ signal }) => departuresApiRequest.list(input, signal),
    enabled: Boolean(reader) && enabled,
  });
}

export function useUpdateDepartureStatus(reader: DepartureReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateDepartureStatus) =>
      departuresApiRequest.updateStatus(input),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: departureQueryKeys.lists(reader),
        }),
        client.invalidateQueries({
          queryKey: departureQueryKeys.details(reader),
        }),
        client.invalidateQueries({ queryKey: ["tours"] }),
      ]),
  });
}

export function useDeleteDepartures(reader: DepartureReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: departuresApiRequest.deleteMany,
    onSuccess: (_result, ids) => {
      for (const id of ids) {
        client.removeQueries({
          queryKey: [...departureQueryKeys.details(reader), id],
        });
      }

      return Promise.all([
        client.invalidateQueries({
          queryKey: departureQueryKeys.lists(reader),
        }),
        client.invalidateQueries({ queryKey: ["tours"] }),
      ]);
    },
  });
}

export function useDeparture(
  reader: DepartureReader,
  locale: string,
  id?: string,
) {
  return useQuery({
    queryKey: [...departureQueryKeys.details(reader), id, locale],
    queryFn: ({ signal }) => departuresApiRequest.get(id ?? "", locale, signal),
    enabled: Boolean(id),
  });
}

export function useDepartureTours(
  reader: DepartureReader,
  locale: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: departureQueryKeys.tours(reader, locale),
    queryFn: ({ signal }) => departuresApiRequest.tours(locale, signal),
    enabled,
  });
}

export function useSaveDeparture(
  reader: DepartureReader,
  locale: string,
  id?: string,
) {
  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: (input: WriteDeparture) =>
      id
        ? departuresApiRequest.update(id, input, locale)
        : departuresApiRequest.create(input, locale, reader.actorId),
    onSuccess: (departure) => {
      if (id) {
        client.setQueryData(
          [...departureQueryKeys.details(reader), departure.id, locale],
          departure,
        );
      }

      return Promise.all([
        client.invalidateQueries({
          queryKey: departureQueryKeys.lists(reader),
        }),
        client.invalidateQueries({
          queryKey: [...departureQueryKeys.details(reader), departure.id],
        }),
        client.invalidateQueries({ queryKey: ["tours"] }),
      ]);
    },
  });

  return {
    ...mutation,
    discardKey: () => departuresApiRequest.resetCreate(locale, reader.actorId),
  };
}
