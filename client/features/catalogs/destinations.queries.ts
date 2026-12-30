"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { destinationsApi } from "./destinations.api";
import { DestinationFormSchema } from "./destinations.schema";
import { useCatalogBulkMutation } from "./catalog-bulk.queries";

export type CatalogReader = { actorId: string; roleId: string };

export function useDestinationUsage(
  reader: CatalogReader,
  id: string,
  locale: string,
  canViewTours: boolean,
) {
  return useQuery({
    queryKey: ["destinations", reader, "usage", id, locale, canViewTours],
    queryFn: ({ signal }) => destinationsApi.usage(id, locale, signal),
    enabled: Boolean(id),
    staleTime: 0,
  });
}

export function useDestinations(reader: CatalogReader, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ["destinations", reader];
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey }),
      client.invalidateQueries({ queryKey: ["tours", "public"] }),
    ]);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => destinationsApi.list(signal),
    enabled,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: destinationsApi.save,
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: destinationsApi.delete,
    onSuccess: refresh,
  });

  const bulk = useCatalogBulkMutation({
    list: destinationsApi.list,
    setActive: (item, active) =>
      destinationsApi.save({
        id: item.id,
        values: DestinationFormSchema.parse({ ...item, active }),
      }),
    remove: destinationsApi.delete,
    refresh,
  });

  return { query, save, remove, bulk };
}
