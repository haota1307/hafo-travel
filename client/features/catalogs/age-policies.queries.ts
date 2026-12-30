"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agePoliciesApi } from "./age-policies.api";
import {
  AgePolicyFormSchema,
  type ManagedAgePolicy,
} from "./age-policies.schema";
import { useCatalogBulkMutation } from "./catalog-bulk.queries";
import type { CatalogReader } from "./destinations.queries";

export function useAgePolicyUsage(
  reader: CatalogReader,
  id: string,
  locale: string,
  canViewTours: boolean,
) {
  return useQuery({
    queryKey: ["agePolicies", reader, "usage", id, locale, canViewTours],
    queryFn: ({ signal }) => agePoliciesApi.usage(id, locale, signal),
    enabled: Boolean(id),
    staleTime: 0,
  });
}

function agePair(item: ManagedAgePolicy) {
  return `${item.childMinAge}:${item.adultMinAge}`;
}

function duplicateAges(rows: ManagedAgePolicy[], ids: string[]) {
  const selected = new Set(ids);
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const row of rows) {
    const pair = agePair(row);

    if (seen.has(pair)) {
      duplicates.add(pair);
    }

    seen.add(pair);
  }

  return new Map(
    rows
      .filter((row) => selected.has(row.id) && duplicates.has(agePair(row)))
      .map((row) => [row.id, agePair(row)]),
  );
}

export function useAgePolicies(reader: CatalogReader, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ["agePolicies", reader];
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["agePolicies"] }),
      client.invalidateQueries({ queryKey: ["tours", reader, "detail"] }),
    ]);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => agePoliciesApi.list(signal),
    enabled,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: agePoliciesApi.save,
    onSuccess: refresh,
  });
  const setDefault = useMutation({
    mutationFn: agePoliciesApi.setDefault,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: agePoliciesApi.delete,
    onSuccess: refresh,
  });

  const bulk = useCatalogBulkMutation({
    list: agePoliciesApi.list,
    setActive: (item, active, confirmedAges) =>
      agePoliciesApi.save({
        id: item.id,
        values: AgePolicyFormSchema.parse({ ...item, active }),
        confirmDuplicateAges: confirmedAges === agePair(item),
      }),
    remove: agePoliciesApi.delete,
    refresh,
  });

  return {
    query,
    save,
    setDefault,
    remove,
    bulk,
    getDuplicateAges: (ids: string[]) => duplicateAges(query.data ?? [], ids),
  };
}
