"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { scopedQuery } from "@/lib/scoped-query";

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
  const { canView, can } = usePagePermissions("sagas", permissions);
  const canRetry = can("saga.retry");
  const canSync =
    usePagePermissions("payments", permissions).canView &&
    permissions.includes("payment.sync");

  return useQuery({
    queryKey: [
      "sagas",
      "progress",
      scope,
      id,
      reader,
      canView,
      canRetry,
      canSync,
    ],
    enabled: !!id,
    queryFn: ({ signal }) => sagasApiRequest.progress(scope, id ?? "", signal),
    select: (items) =>
      items.map((item) => ({
        ...item,
        runId: canView ? item.runId : undefined,
        adjustmentId: (item.step === "collection" ? canSync : canRetry)
          ? item.adjustmentId
          : undefined,
      })),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.some((item) => item.status !== "completed") ? 3000 : 15000,
  });
}

export function useRetryAdjustment() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ id, step }: { id: string; step: string }) =>
      sagasApiRequest.retryAdjustment(id, step),
    onSettled: () => client.invalidateQueries({ queryKey: ["sagas"] }),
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
    refetchInterval: ({ state }) =>
      ["running", "waiting", "compensating"].includes(state.data?.status ?? "")
        ? 3000
        : false,
  });
}

export function useGetSagas(
  readerId: string,
  readerRoleId: string,
  params: SagaListParams,
  enabled: boolean,
) {
  return useQuery({
    ...scopedQuery(["sagas", readerId, readerRoleId, "list"], params),
    queryFn: ({ signal }) => sagasApiRequest.list(params, signal),
    enabled,
    staleTime: 0,
  });
}
