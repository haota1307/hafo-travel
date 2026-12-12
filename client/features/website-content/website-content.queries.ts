"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { websiteContentApi } from "@/features/website-content/website-content.api";
import type {
  ContentData,
  ContentListParams,
  ContentLocale,
  ContentSummary,
} from "@/features/website-content/website-content.schema";

export type ContentReader = { actorId: string; roleId: string };

const contentKey = ["website-content"] as const;

function contentDetailKey(
  reader: ContentReader,
  id: string,
  locale: ContentLocale,
) {
  return [...contentKey, reader, "detail", id, locale] as const;
}

export function useWebsiteContentList(
  reader: ContentReader,
  params: ContentListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...contentKey, reader, "list", params],
    queryFn: ({ signal }) => websiteContentApi.list(params, signal),
    enabled,
  });
}

export function useWebsiteContentOwners(
  reader: ContentReader,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...contentKey, reader, "owners"],
    queryFn: ({ signal }) => websiteContentApi.owners(signal),
    enabled,
  });
}

export function useWebsiteContentDetail(
  reader: ContentReader,
  id: string,
  locale: ContentLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: contentDetailKey(reader, id, locale),
    queryFn: ({ signal }) => websiteContentApi.detail(id, locale, signal),
    enabled,
  });
}

export function useWebsiteContentLinks(
  reader: ContentReader,
  locale: ContentLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...contentKey, reader, "links", locale],
    queryFn: ({ signal }) => websiteContentApi.links(locale, signal),
    enabled,
  });
}

export function useWebsiteContentLinkOptions(
  reader: ContentReader,
  locale: ContentLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...contentKey, reader, "link-options", locale],
    queryFn: async ({ signal }) => {
      const first = await websiteContentApi.list(
        { locale, page: 1, limit: 100 },
        signal,
      );
      const items = [...first.items];

      for (let page = 2; items.length < first.total; page++) {
        const next = await websiteContentApi.list(
          { locale, page, limit: 100 },
          signal,
        );

        if (!next.items.length) {
          break;
        }

        items.push(...next.items);
      }

      return { items, total: first.total };
    },
    enabled,
  });
}

export function usePublishedExperiences(
  locale: ContentLocale,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...contentKey, "public-experiences", locale],
    queryFn: ({ signal }) =>
      websiteContentApi.publicDetail("experiences", locale, "builtin", signal),
    enabled,
  });
}

export function useCreateWebsiteContent(reader: ContentReader) {
  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: (title: string) =>
      websiteContentApi.create(title, reader.actorId),
    onSuccess: () =>
      void client.invalidateQueries({
        queryKey: [...contentKey, reader, "list"],
      }),
  });

  return {
    ...mutation,
    discardKey: () => websiteContentApi.resetCreate(reader.actorId),
  };
}

export function useAssignWebsiteContent() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ownerId }: { id: string; ownerId: string | null }) =>
      websiteContentApi.setOwner(id, ownerId),
    onSuccess: () => void client.invalidateQueries({ queryKey: contentKey }),
  });
}

export function useSetWebsiteContentDeleted() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (page: ContentSummary) =>
      websiteContentApi.setDeleted(page.id, !page.archived),
    onSuccess: () => void client.invalidateQueries({ queryKey: contentKey }),
  });
}

export function useWriteWebsiteContent(reader: ContentReader, id: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({
      locale,
      version,
      page,
      publish,
    }: {
      locale: ContentLocale;
      version: number;
      page: ContentData;
      publish: boolean;
    }) => websiteContentApi.write(id, locale, version, page, publish),
    onSuccess: async (result, { locale, publish }) => {
      const queryKey = contentDetailKey(reader, id, locale);

      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData<typeof result>(queryKey, (current) =>
        current && current.version > result.version ? current : result,
      );

      if (publish) {
        await client.invalidateQueries({ queryKey: contentKey });
      } else {
        void client.invalidateQueries({
          queryKey: [...contentKey, reader, "list"],
        });
      }
    },
  });
}

export function useUnpublishWebsiteContent(id: string, locale: ContentLocale) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => websiteContentApi.unpublish(id, locale),
    onSuccess: () => void client.invalidateQueries({ queryKey: contentKey }),
  });
}
