"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inquiriesApiRequest } from "./inquiries.api";
import type {
  CreateInquiryInput,
  InquiryListParams,
  InquiryProcessingInput,
} from "./inquiries.schema";

export type InquiryReader = { actorId: string; roleId: string };

export const inquiriesQueryKeys = {
  lists: (reader: InquiryReader) => ["inquiries", reader, "list"] as const,
  details: (reader: InquiryReader) => ["inquiries", reader, "detail"] as const,
  overview: (reader: InquiryReader | null) =>
    ["inquiries", reader, "overview"] as const,
  owners: (reader: InquiryReader) => ["inquiries", reader, "owners"] as const,
};

export function useSubmitInquiry() {
  const mutation = useMutation({
    mutationFn: inquiriesApiRequest.submit,
    retry: false,
  });

  return { ...mutation, discardKey: inquiriesApiRequest.resetSubmit };
}

export function useGetInquiries(
  reader: InquiryReader,
  params: InquiryListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...inquiriesQueryKeys.lists(reader), params],
    queryFn: ({ signal }) => inquiriesApiRequest.list(params, signal),
    enabled,
    staleTime: 0,
  });
}

export function useGetInquiry(reader: InquiryReader, id: string) {
  return useQuery({
    queryKey: [...inquiriesQueryKeys.details(reader), id],
    queryFn: ({ signal }) => inquiriesApiRequest.detail(id, signal),
    staleTime: 0,
  });
}

export function useGetInquiryOverview(reader: InquiryReader | null) {
  return useQuery({
    queryKey: inquiriesQueryKeys.overview(reader),
    queryFn: ({ signal }) => inquiriesApiRequest.overview(signal),
    enabled: Boolean(reader),
    staleTime: 0,
  });
}

export function useGetInquiryOwners(reader: InquiryReader) {
  return useQuery({
    queryKey: inquiriesQueryKeys.owners(reader),
    queryFn: ({ signal }) => inquiriesApiRequest.owners(signal),
    staleTime: 0,
  });
}

function useRefreshInquiries(reader: InquiryReader) {
  const client = useQueryClient();

  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: inquiriesQueryKeys.lists(reader) }),
      client.invalidateQueries({
        queryKey: inquiriesQueryKeys.details(reader),
      }),
      client.invalidateQueries({
        queryKey: inquiriesQueryKeys.overview(reader),
      }),
    ]);
}

export function useCreateInquiry(reader: InquiryReader) {
  const refresh = useRefreshInquiries(reader);

  const mutation = useMutation({
    mutationFn: (input: CreateInquiryInput) =>
      inquiriesApiRequest.create(input, reader.actorId),
    retry: false,
    onSuccess: refresh,
  });

  return {
    ...mutation,
    discardKey: () => inquiriesApiRequest.resetCreate(reader.actorId),
  };
}

export function useDeleteInquiries(reader: InquiryReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: inquiriesApiRequest.removeMany,
    onSuccess: (_result, ids) => {
      for (const id of ids) {
        client.removeQueries({
          queryKey: [...inquiriesQueryKeys.details(reader), id],
          exact: true,
        });
      }
    },
    onSettled: () => {
      void client.invalidateQueries({
        queryKey: inquiriesQueryKeys.lists(reader),
      });
      void client.invalidateQueries({
        queryKey: inquiriesQueryKeys.overview(reader),
      });
    },
  });
}

export function useUpdateInquiry(reader: InquiryReader, id: string) {
  const refresh = useRefreshInquiries(reader);

  return useMutation({
    mutationFn: (input: InquiryProcessingInput) =>
      inquiriesApiRequest.update(id, input),
    onSuccess: refresh,
  });
}

export function useUpdateInquiries(reader: InquiryReader) {
  const refresh = useRefreshInquiries(reader);

  return useMutation({
    mutationFn: inquiriesApiRequest.updateMany,
    onSuccess: refresh,
  });
}
