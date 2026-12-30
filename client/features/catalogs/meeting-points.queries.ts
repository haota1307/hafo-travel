"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDateOnly } from "@/lib/format-date-time";
import type { CatalogReader } from "./destinations.queries";
import { meetingPointsApi } from "./meeting-points.api";
import { MeetingPointFormSchema } from "./meeting-points.schema";
import { useCatalogBulkMutation } from "./catalog-bulk.queries";

export function useMeetingPointUsage(
  reader: CatalogReader,
  id: string,
  locale: string,
  canViewDetails: boolean,
) {
  return useQuery({
    queryKey: ["meeting-points", reader, "usage", id, locale, canViewDetails],
    queryFn: ({ signal }) => meetingPointsApi.usage(id, locale, signal),
    enabled: Boolean(id),
    staleTime: 0,
    select: ({ total, items }) => ({
      total,
      items: items.map(({ id, code, title, departureDate }) => ({
        id,
        title: [code, title, formatDateOnly(departureDate)].join(" · "),
      })),
    }),
  });
}

export function useMeetingPointOptions(reader: CatalogReader) {
  return useQuery({
    queryKey: ["meeting-points", reader, "options"],
    queryFn: ({ signal }) => meetingPointsApi.options(signal),
    staleTime: 0,
  });
}

export function useMeetingPoints(reader: CatalogReader, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ["meeting-points", reader];
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey }),
      client.invalidateQueries({
        queryKey: ["departure-operations", reader, "detail"],
      }),
    ]);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => meetingPointsApi.list(signal),
    enabled,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: meetingPointsApi.save,
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: meetingPointsApi.delete,
    onSuccess: refresh,
  });

  const bulk = useCatalogBulkMutation({
    list: meetingPointsApi.list,
    setActive: (item, active) =>
      meetingPointsApi.save({
        id: item.id,
        values: MeetingPointFormSchema.parse({ ...item, active }),
      }),
    remove: meetingPointsApi.delete,
    refresh,
  });

  return { query, save, remove, bulk };
}
