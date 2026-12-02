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
  useRefreshAccountBatch,
  useRefreshAccounts,
} from "./account-queries";
import { rolesQueryKeys } from "@/features/roles/roles-query-keys";

import { useAvatarUpload } from "@/features/media/media.queries";
import { useRouter } from "@/i18n/navigation";
import { authQueryKeys } from "@/features/auth/auth.queries";
import { usersApiRequest } from "./users.api";
import type {
  InviteUserForm,
  UserListSort,
  UserProfileUpdate,
} from "./users.schema";

export const usersQueryKeys = createAccountQueryKeys("users");

export const internalAccountQueries = {
  api: usersApiRequest,
  keys: usersQueryKeys,
};

const ownProfileKey = (actorId: string) => ["own-profile", actorId] as const;

export function useOwnProfile(actorId: string) {
  return useQuery({
    queryKey: ownProfileKey(actorId),
    queryFn: ({ signal }) => usersApiRequest.ownProfile(signal),
  });
}

export function useUpdateOwnProfile(actorId: string, avatar?: File | null) {
  const router = useRouter();
  const uploadAvatar = useAvatarUpload(avatar);
  const client = useQueryClient();
  const refresh = useRefreshAccounts(actorId, internalAccountQueries);

  return useMutation({
    mutationFn: async (changes: UserProfileUpdate) => {
      const avatarMediaId = await uploadAvatar();

      return usersApiRequest.updateOwnProfile({
        ...changes,
        avatarMediaId,
      });
    },
    onSuccess: async (user) => {
      client.setQueryData(ownProfileKey(actorId), user);
      router.refresh();
      await Promise.all([
        refresh([user]),
        client.invalidateQueries({ queryKey: authQueryKeys.session }),
      ]);
    },
  });
}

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
  const refresh = useRefreshAccountBatch(actorId, internalAccountQueries);
  const refreshRoleCounts = useRefreshRoleCounts(actorId);

  return useMutation({
    mutationFn: ({ userIds, roleId }: { userIds: string[]; roleId: string }) =>
      usersApiRequest.updateRoles(userIds, roleId),
    onSuccess: ({ updatedCount }, { userIds }) =>
      Promise.all([
        refresh(userIds),
        updatedCount ? refreshRoleCounts() : undefined,
      ]),
  });
}

export function useUpdateUserRole(actorId: string, userId: string) {
  const refresh = useRefreshAccounts(actorId, internalAccountQueries);
  const refreshRoleCounts = useRefreshRoleCounts(actorId);

  return useMutation({
    mutationFn: (roleId: string) => usersApiRequest.updateRole(userId, roleId),
    onSuccess: (user) => Promise.all([refresh([user]), refreshRoleCounts()]),
  });
}

export function useDeleteUsers(actorId: string) {
  const client = useQueryClient();
  const refreshRoleCounts = useRefreshRoleCounts(actorId);

  return useMutation({
    mutationFn: usersApiRequest.deleteMany,
    onSuccess: (_result, userIds) => {
      for (const userId of userIds) {
        client.removeQueries({
          queryKey: usersQueryKeys.detail(actorId, userId),
          exact: true,
        });
      }

      return Promise.all([
        client.invalidateQueries({ queryKey: usersQueryKeys.list(actorId) }),
        refreshRoleCounts(),
      ]);
    },
  });
}
