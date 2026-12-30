"use client";

import {
  keepPreviousData,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { sagasApiRequest } from "./sagas.api";
import type {
  OperationScope,
  SagaDecision,
  SagaListParams,
} from "./sagas.schema";

export function useOperationProgress(
  scope: OperationScope,
  id: string | undefined,
  reader: { actorId: string; roleId: string },
  permissions: string[],
) {
  const { canView } = usePagePermissions("sagas", permissions);

  return useQuery({
    queryKey: ["sagas", "progress", scope, id, reader, canView],
    enabled: !!id,
    queryFn: ({ signal }) => sagasApiRequest.progress(scope, id ?? "", signal),
    select: (items) =>
      canView ? items : items.map((item) => ({ ...item, runId: undefined })),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.some((item) => item.status !== "completed") ? 3000 : 15000,
  });
}

export function useInterveneSaga(id: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (decision: SagaDecision) =>
      sagasApiRequest.intervene(id, decision),
    onSettled: () => client.invalidateQueries({ queryKey: ["sagas"] }),
  });
}

const sagasQueryKeys = {
  detail: (
    readerId: string,
    readerRoleId: string,
    id: string,
    canViewBooking: boolean,
  ) => ["sagas", readerId, readerRoleId, "detail", id, canViewBooking] as const,
  list: (readerId: string, readerRoleId: string, params: SagaListParams) =>
    ["sagas", readerId, readerRoleId, "list", params] as const,
};

export function useGetSaga(
  readerId: string,
  readerRoleId: string,
  id: string,
  canViewBooking: boolean,
) {
  return useQuery({
    queryKey: sagasQueryKeys.detail(readerId, readerRoleId, id, canViewBooking),
    queryFn: ({ signal }) => sagasApiRequest.detail(id, signal),
    staleTime: 0,
  });
}

export function useGetSagas(
  readerId: string,
  readerRoleId: string,
  params: SagaListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: sagasQueryKeys.list(readerId, readerRoleId, params),
    queryFn: ({ signal }) => sagasApiRequest.list(params, signal),
    placeholderData: keepPreviousData,
    enabled,
    staleTime: 0,
  });
}
