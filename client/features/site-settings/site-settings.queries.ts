"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { siteSettingsApiRequest } from "./site-settings.api";
import type { SiteSettingsFormValues } from "./site-settings.schema";

const siteSettingsQueryKey = ["site-settings"] as const;

export function useGetSiteSettings() {
  return useQuery({
    queryKey: siteSettingsQueryKey,
    queryFn: ({ signal }) => siteSettingsApiRequest.get({ signal }),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useUpdateSiteSettings(version: number) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (values: SiteSettingsFormValues) =>
      siteSettingsApiRequest.update(version, values),
    onSuccess: (settings) => {
      client.setQueryData(siteSettingsQueryKey, settings);
    },
  });
}
