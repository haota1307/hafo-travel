"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { auditLogsApiRequest } from "./audit-logs.api";
import type { AuditListParams } from "./audit-logs.schema";

const auditLogsQueryKeys = {
  list: (readerId: string, readerRoleId: string, params: AuditListParams) =>
    ["audit-logs", readerId, readerRoleId, "list", params] as const,
};

export function useGetAuditLogs(
  readerId: string,
  readerRoleId: string,
  params: AuditListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: auditLogsQueryKeys.list(readerId, readerRoleId, params),
    queryFn: ({ signal }) => auditLogsApiRequest.list(params, signal),
    placeholderData: keepPreviousData,
    enabled,
    staleTime: 0,
  });
}
