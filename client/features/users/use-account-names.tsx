"use client";

import { z } from "zod";
import { customersApiRequest } from "@/features/customers/customers.api";
import { customersQueryKeys } from "@/features/customers/customers.queries";

import { useQueries } from "@tanstack/react-query";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { usersApiRequest } from "@/features/users/users.api";
import { usersQueryKeys } from "@/features/users/users.queries";
import { accountBatchLimit, UserIdSchema } from "@/features/users/users.schema";
import { Link } from "@/i18n/navigation";

export function useAccountNames(
  actorId: string,
  actorName: string | undefined,
  permissions: string[],
  ids: (string | undefined)[],
  includeCustomers = false,
) {
  const access = usePagePermissions("users", permissions);
  const customers = usePagePermissions("customers", permissions);
  const others = [...new Set(ids)]
    .filter(
      (id): id is string =>
        !!id &&
        id !== "system" &&
        (id !== actorId || !actorName) &&
        UserIdSchema.safeParse(id).success,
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
      queryKey: [...usersQueryKeys.list(actorId), "account-names", userIds],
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

  const customerIds =
    includeCustomers &&
    customers.canViewDetails &&
    access.canView &&
    results.every((result) => result.isSuccess)
      ? others.filter((id) => !names.has(id) && z.uuid().safeParse(id).success)
      : [];
  const customerResults = useQueries({
    queries: customerIds.map((id) => ({
      queryKey: customersQueryKeys.detail(actorId, id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        customersApiRequest.detail(id, signal),
      staleTime: 60_000,
      retry: false,
    })),
  });

  for (const { data } of customerResults) {
    if (data?.fullName.trim()) {
      names.set(data.userId, data.fullName);
    }
  }

  function label(id?: string) {
    if (!id) {
      return "—";
    }

    return names.get(id) ?? (z.uuid().safeParse(id).success ? "—" : id);
  }

  function render(id: string, fallback = "—") {
    const name = names.get(id);

    const customer = customerIds.includes(id);

    if (!name || !(customer ? customers : access).canViewDetails) {
      return name || fallback;
    }

    return (
      <Link
        className="hover:text-table-action focus-visible:text-table-action"
        href={{
          pathname: customer ? "/dashboard/customers" : "/dashboard/users",
          query: { record: id },
        }}
      >
        {name}
      </Link>
    );
  }

  return {
    names,
    render,
    label,
    loading: [...results, ...customerResults].some(
      (result) => result.isPending,
    ),
  };
}
