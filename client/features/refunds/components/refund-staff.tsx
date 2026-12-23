"use client";

import { useQueries } from "@tanstack/react-query";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { usersApiRequest } from "@/features/users/users.api";
import { usersQueryKeys } from "@/features/users/users.queries";
import { accountBatchLimit, UserIdSchema } from "@/features/users/users.schema";
import { Link } from "@/i18n/navigation";

export function useRefundStaff(
  actorId: string,
  actorName: string | undefined,
  permissions: string[],
  ids: string[],
) {
  const access = usePagePermissions("users", permissions);
  const others = [...new Set(ids)]
    .filter(
      (id) =>
        (id !== actorId || !actorName) && UserIdSchema.safeParse(id).success,
    )
    .sort();
  const batches: string[][] = [];

  if (access.canView) {
    for (let i = 0; i < others.length; i += accountBatchLimit) {
      batches.push(others.slice(i, i + accountBatchLimit));
    }
  }

  const results = useQueries({
    queries: batches.map((userIds) => ({
      queryKey: [...usersQueryKeys.list(actorId), "refund-staff", userIds],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        usersApiRequest.list(signal, undefined, userIds),
      staleTime: 60_000,
      retry: false,
    })),
  });
  const names = new Map<string, string>();

  if (actorName) {
    names.set(actorId, actorName);
  }

  for (const result of results) {
    for (const user of result.data ?? []) {
      if (user.fullName.trim()) {
        names.set(user.userId, user.fullName);
      }
    }
  }

  function render(id: string) {
    const name = names.get(id);

    if (!name || !access.canViewDetails) {
      return name || "—";
    }

    return (
      <Link
        className="hover:text-table-action focus-visible:text-table-action"
        href={{ pathname: "/dashboard/users", query: { record: id } }}
      >
        {name}
      </Link>
    );
  }

  return { names, render, loading: results.some((result) => result.isPending) };
}
