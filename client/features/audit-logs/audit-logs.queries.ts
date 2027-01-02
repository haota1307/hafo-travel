"use client";

import { useQuery } from "@tanstack/react-query";
import { scopedQuery } from "@/lib/scoped-query";

import { auditLogsApiRequest } from "./audit-logs.api";
import type { AuditListParams } from "./audit-logs.schema";

export function useGetAuditLogs(
  readerId: string,
  readerRoleId: string,
  params: AuditListParams,
  enabled: boolean,
) {
  return useQuery({
    ...scopedQuery(["audit-logs", readerId, readerRoleId, "list"], params),
    queryFn: ({ signal }) => auditLogsApiRequest.list(params, signal),
    enabled,
    staleTime: 0,
  });
}
