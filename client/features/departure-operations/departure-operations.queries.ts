"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DepartureReader } from "@/features/departures/departures.queries";
import type { DepartureAttendanceInput } from "./departure-attendance.schema";
import type { DeparturePassengerInput } from "./departure-manifest.schema";
import type { UpdateDepartureMeeting } from "./departure-meeting.schema";
import { departureOperationsApi } from "./departure-operations.api";
import type { DepartureOperationListInput } from "./departure-operations.schema";

export const departureOperationQueryKeys = {
  overview: (reader: DepartureReader | null) =>
    ["overview", "departure-operations", reader] as const,
  list: (reader: DepartureReader) =>
    ["departure-operations", reader, "list"] as const,
  detail: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "detail", id] as const,
  manifest: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "manifest", id] as const,
  history: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "history", id] as const,
  notifications: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "notifications", id] as const,
  readiness: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "readiness", id] as const,
  summaries: (reader: DepartureReader) =>
    ["departure-operations", reader, "task-summaries"] as const,
  tasks: (reader: DepartureReader, id: string) =>
    ["departure-operations", reader, "tasks", id] as const,
  operators: (reader: DepartureReader) =>
    ["departure-operations", reader, "operators"] as const,
};

export function useDepartureOperationOverview(reader: DepartureReader | null) {
  return useQuery({
    queryKey: departureOperationQueryKeys.overview(reader),
    queryFn: ({ signal }) => departureOperationsApi.overview(signal),
    enabled: Boolean(reader),
    retry: false,
  });
}

export function useDepartureOperations(
  reader: DepartureReader,
  input: DepartureOperationListInput,
  enabled = true,
) {
  return useQuery({
    queryKey: [...departureOperationQueryKeys.list(reader), input],
    queryFn: ({ signal }) => departureOperationsApi.list(input, signal),
    enabled,
  });
}

export function useDepartureOperation(
  reader: DepartureReader,
  id: string,
  locale: string,
  enabled = true,
) {
  return useQuery({
    queryKey: [...departureOperationQueryKeys.detail(reader, id), locale],
    queryFn: ({ signal }) => departureOperationsApi.get(id, locale, signal),
    enabled,
  });
}

export function useDepartureManifest(
  reader: DepartureReader,
  id: string,
  locale: string,
  enabled = true,
) {
  return useQuery({
    queryKey: [...departureOperationQueryKeys.manifest(reader, id), locale],
    queryFn: ({ signal }) =>
      departureOperationsApi.manifest(id, locale, signal),
    enabled,
  });
}

export function useUpdateDepartureMeeting(
  reader: DepartureReader,
  id: string,
  locale: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (meeting: UpdateDepartureMeeting) =>
      departureOperationsApi.updateMeeting(id, locale, meeting),
    onSuccess: (operation) => {
      const detailKey = departureOperationQueryKeys.detail(reader, id);
      client.setQueryData([...detailKey, locale], operation);

      return Promise.all(
        [
          departureOperationQueryKeys.list(reader),
          detailKey,
          departureOperationQueryKeys.history(reader, id),
          departureOperationQueryKeys.notifications(reader, id),
          ["meeting-points", reader],
          ["booking"],
          ["bookings"],
          ["customer-bookings"],
          ["overview"],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useDepartureOperationHistory(
  reader: DepartureReader,
  id: string,
  locale: string,
) {
  return useQuery({
    queryKey: [...departureOperationQueryKeys.history(reader, id), locale],
    queryFn: ({ signal }) => departureOperationsApi.history(id, locale, signal),
  });
}

export function useUpdateDeparturePassenger(
  reader: DepartureReader,
  id: string,
  bookingId: string,
  locale: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: DeparturePassengerInput) =>
      departureOperationsApi.updatePassenger(id, bookingId, locale, input),
    onSuccess: () =>
      Promise.all(
        [
          departureOperationQueryKeys.list(reader),
          departureOperationQueryKeys.detail(reader, id),
          departureOperationQueryKeys.manifest(reader, id),
          departureOperationQueryKeys.history(reader, id),
          departureOperationQueryKeys.readiness(reader, id),
          departureOperationQueryKeys.overview(reader),
          ["booking", reader, locale, bookingId],
          ["booking-history", reader, locale, bookingId],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
}

export function useCancellationCases(reader: DepartureReader, id?: string) {
  const client = useQueryClient();
  const queryKey = ["departure-operations", reader, "cases"];
  const list = useQuery({
    queryKey: [...queryKey, id],
    queryFn: ({ signal }) => departureOperationsApi.cases(signal, id),
    refetchInterval: 60000,
  });
  const update = useMutation({
    mutationFn: departureOperationsApi.updateCase,
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });

  return { list, update };
}

export function useDepartureOperators(reader: DepartureReader, enabled = true) {
  return useQuery({
    enabled,
    queryKey: departureOperationQueryKeys.operators(reader),
    queryFn: ({ signal }) => departureOperationsApi.operators(signal),
  });
}

export function useUpdateDepartureOperator(
  reader: DepartureReader,
  id: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (operatorId: string | null) =>
      departureOperationsApi.updateOperator(id, operatorId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: departureOperationQueryKeys.list(reader),
        }),
        queryClient.invalidateQueries({
          queryKey: departureOperationQueryKeys.detail(reader, id),
        }),
        queryClient.invalidateQueries({
          queryKey: departureOperationQueryKeys.history(reader, id),
        }),
      ]),
  });
}

export function useConfirmDeparture(reader: DepartureReader, id: string) {
  return useDepartureStatusChange(reader, id, departureOperationsApi.confirm);
}

export function useCancelDeparture(reader: DepartureReader, id: string) {
  return useDepartureStatusChange(reader, id, departureOperationsApi.cancel);
}

export function useCancellationPreview(
  reader: DepartureReader,
  id: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [
      ...departureOperationQueryKeys.detail(reader, id),
      "cancellation",
    ],
    queryFn: ({ signal }) => departureOperationsApi.cancellation(id, signal),
    enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
}

export function useDepartureTasks(reader: DepartureReader, id: string) {
  return useQuery({
    queryKey: departureOperationQueryKeys.tasks(reader, id),
    queryFn: ({ signal }) => departureOperationsApi.tasks(id, signal),
    refetchInterval: 30000,
  });
}

export function useTaskSummaries(reader: DepartureReader, enabled: boolean) {
  return useQuery({
    queryKey: departureOperationQueryKeys.summaries(reader),
    queryFn: ({ signal }) => departureOperationsApi.taskSummaries(signal),
    refetchInterval: 30000,
    enabled,
  });
}

export function useAddTask(reader: DepartureReader, id: string) {
  return useDepartureStatusChange(reader, id, departureOperationsApi.addTask);
}

export function useUpdateTask(reader: DepartureReader, id: string) {
  return useDepartureStatusChange(
    reader,
    id,
    departureOperationsApi.updateTask,
  );
}

export function useDownloadProof(id: string) {
  return useMutation({
    mutationFn: (proofId: string) =>
      departureOperationsApi.downloadProof(id, proofId),
  });
}

export function useCompleteDeparture(reader: DepartureReader, id: string) {
  return useDepartureStatusChange(reader, id, departureOperationsApi.complete);
}

export function useReopenDeparture(
  reader: DepartureReader,
  id: string,
  completion: boolean,
) {
  return useDepartureStatusChange(
    reader,
    id,
    completion
      ? departureOperationsApi.reopenCompletion
      : departureOperationsApi.reopen,
  );
}

function useDepartureStatusChange<T>(
  reader: DepartureReader,
  id: string,
  change: (id: string, input: T) => Promise<void>,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: T) => change(id, input),
    onSuccess: () =>
      Promise.all(
        [
          departureOperationQueryKeys.list(reader),
          departureOperationQueryKeys.detail(reader, id),
          departureOperationQueryKeys.manifest(reader, id),
          departureOperationQueryKeys.history(reader, id),
          departureOperationQueryKeys.notifications(reader, id),
          departureOperationQueryKeys.summaries(reader),
          departureOperationQueryKeys.tasks(reader, id),
          departureOperationQueryKeys.readiness(reader, id),
          ["departures"],
          ["booking"],
          ["bookings"],
          ["customer-bookings"],
          ["overview"],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}

export function useDepartureReadiness(reader: DepartureReader, id: string) {
  return useQuery({
    queryKey: departureOperationQueryKeys.readiness(reader, id),
    queryFn: ({ signal }) => departureOperationsApi.readiness(id, signal),
    enabled: false,
    gcTime: 0,
    retry: false,
  });
}

export function useUpdateDepartureAttendance(
  reader: DepartureReader,
  id: string,
  locale: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: DepartureAttendanceInput) =>
      departureOperationsApi.updateAttendance(id, input),
    onSuccess: (_, { bookingId }) =>
      Promise.all(
        [
          departureOperationQueryKeys.list(reader),
          departureOperationQueryKeys.detail(reader, id),
          departureOperationQueryKeys.manifest(reader, id),
          departureOperationQueryKeys.history(reader, id),
          ["booking", reader, locale, bookingId],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
    onError: () =>
      client.invalidateQueries({
        queryKey: departureOperationQueryKeys.manifest(reader, id),
      }),
  });
}

export function useStartDepartureGathering(
  reader: DepartureReader,
  id: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => departureOperationsApi.startGathering(id),
    onSuccess: () =>
      Promise.all(
        [
          departureOperationQueryKeys.list(reader),
          departureOperationQueryKeys.detail(reader, id),
          departureOperationQueryKeys.history(reader, id),
          ["departures"],
          ["customer-bookings"],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}
