"use client";

import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAvatarUpload } from "@/features/media/media.queries";
import { useRouter } from "@/i18n/navigation";
import type { createAccountApi } from "./account-api";
import type { InternalUser, UserProfileUpdate } from "./users.schema";

export function createAccountQueryKeys(domain: string) {
  const details = (actorId: string) => [domain, actorId, "detail"] as const;

  return {
    list: (actorId: string) => [domain, actorId, "list"] as const,
    details,
    detail: (actorId: string, userId: string | undefined) =>
      [...details(actorId), userId] as const,
  };
}

export type AccountQueries = {
  api: ReturnType<typeof createAccountApi>;
  keys: ReturnType<typeof createAccountQueryKeys>;
};

export function useGetAccount(
  actorId: string,
  userId: string | undefined,
  accounts: AccountQueries,
) {
  return useQuery({
    queryKey: accounts.keys.detail(actorId, userId),
    queryFn: userId
      ? ({ signal }) => accounts.api.detail(userId, signal)
      : skipToken,
    staleTime: 0,
  });
}

export function useRefreshAccounts(actorId: string, accounts: AccountQueries) {
  const client = useQueryClient();

  return async (users: InternalUser[]) => {
    for (const user of users) {
      client.setQueryData(accounts.keys.detail(actorId, user.userId), user);
    }

    await Promise.all([
      client.invalidateQueries({
        queryKey: accounts.keys.list(actorId),
      }),
      ...users.map((user) =>
        client.invalidateQueries({
          queryKey: accounts.keys.detail(actorId, user.userId),
        }),
      ),
    ]);
  };
}

export function useResendAccountInvitation(
  actorId: string,
  accounts: AccountQueries,
) {
  const refresh = useRefreshAccounts(actorId, accounts);

  return useMutation({
    mutationFn: ({ userId, locale }: { userId: string; locale: string }) =>
      accounts.api.resend(userId, locale),
    onSuccess: ({ user }) => refresh([user]),
  });
}

export function useUpdateAccountProfile(
  actorId: string,
  userId: string,
  accounts: AccountQueries,
  avatar?: File | null,
) {
  const refresh = useRefreshAccounts(actorId, accounts);
  const uploadAvatar = useAvatarUpload(avatar);
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: UserProfileUpdate) => {
      const avatarMediaId = await uploadAvatar();

      return accounts.api.updateProfile(userId, { ...data, avatarMediaId });
    },
    onSuccess: async (user) => {
      await refresh([user]);

      if (user.userId === actorId) {
        router.refresh();
      }
    },
  });
}

export function useUpdateAccountStatus(
  actorId: string,
  userId: string,
  accounts: AccountQueries,
) {
  const refresh = useRefreshAccounts(actorId, accounts);

  return useMutation({
    mutationFn: (locked: boolean) => accounts.api.updateStatus(userId, locked),
    onSuccess: (user) => refresh([user]),
  });
}

export function useRefreshAccountBatch(
  actorId: string,
  accounts: AccountQueries,
) {
  const client = useQueryClient();

  return (userIds: string[]) => {
    const updated = new Set(userIds);

    return Promise.all([
      client.invalidateQueries({ queryKey: accounts.keys.list(actorId) }),
      client.invalidateQueries({
        queryKey: accounts.keys.details(actorId),
        predicate: ({ queryKey }) => {
          const userId = queryKey.at(-1);

          return typeof userId === "string" && updated.has(userId);
        },
      }),
    ]);
  };
}

export function useUpdateAccountStatuses(
  actorId: string,
  accounts: AccountQueries,
) {
  const refresh = useRefreshAccountBatch(actorId, accounts);

  return useMutation({
    mutationFn: ({ userIds, locked }: { userIds: string[]; locked: boolean }) =>
      accounts.api.updateStatuses(userIds, locked),
    onSuccess: (_result, { userIds }) => refresh(userIds),
  });
}
