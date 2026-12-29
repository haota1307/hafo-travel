"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { destinationsApi } from "./destinations.api";

export type CatalogReader = { actorId: string; roleId: string };

export function useDestinations(reader: CatalogReader, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ["destinations", reader];
  const refresh = () => client.invalidateQueries({ queryKey });
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => destinationsApi.list(signal),
    enabled,
  });
  const save = useMutation({
    mutationFn: destinationsApi.save,
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: destinationsApi.delete,
    onSuccess: refresh,
  });

  return { query, save, remove };
}
