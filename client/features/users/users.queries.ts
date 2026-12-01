"use client";

import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  createAccountQueryKeys,
  useRefreshAccounts,
  updateSelectedAccounts,
} from "./account-queries";
import { rolesQueryKeys } from "@/features/roles/roles-query-keys";

import { usersApiRequest } from "./users.api";
import type { InviteUserForm, UserListSort } from "./users.schema";

export const usersQueryKeys = createAccountQueryKeys("users");

export const internalAccountQueries = {
  api: usersApiRequest,
  keys: usersQueryKeys,
};

export function useGetUsers(
  actorId: string,
  enabled: boolean,
  sort?: UserListSort,
) {
  const listKey = usersQueryKeys.list(actorId);

  return useQuery({
    queryKey: sort ? [...listKey, sort] : listKey,
    queryFn: enabled
      ? ({ signal }) => usersApiRequest.list(signal, sort)
      : skipToken,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

function useRefreshRoleCounts(actorId: string) {
  const client = useQueryClient();

  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: rolesQueryKeys.list(actorId) }),
      client.invalidateQueries({ queryKey: rolesQueryKeys.details(actorId) }),
    ]);
}

export function useInviteUser(actorId: string) {
  const refresh = useRefreshAccounts(actorId, internalAccountQueries);
  const refreshRoleCounts = useRefreshRoleCounts(actorId);

  return useMutation({
    mutationFn: ({ form, locale }: { form: InviteUserForm; locale: string }) =>
      usersApiRequest.invite(form, locale),
    onSuccess: async ({ user }) => {
      await Promise.all([refresh([user]), refreshRoleCounts()]);
    },
  });
}

export function useUpdateUsersRole(actorId: string) {
  const refresh = useRefreshAccounts(actorId, internalAccountQueries);
  const refreshRoleCounts = useRefreshRoleCounts(actorId);

  return useMutation({
    mutationFn: ({
      userIds,
      roleId,
    }: {
      userIds: string[];
      roleId: string;
    }) => {
      return updateSelectedAccounts(userIds, (userId) =>
        usersApiRequest.updateRole(userId, roleId),
      );
    },
    onSuccess: async ({ updated }) => {
      await Promise.all([
        refresh(updated),
        updated.length ? refreshRoleCounts() : undefined,
      ]);
    },
  });
}
