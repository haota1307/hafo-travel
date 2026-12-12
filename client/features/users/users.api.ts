import { createAccountApi } from "./account-api";
import http from "@/lib/http";

import {
  AccountBatchResultSchema,
  InternalUserSchema,
  InternalUsersSchema,
  UserInvitationResultSchema,
  type InviteUserForm,
  type UserListSort,
  type UserProfileUpdate,
} from "./users.schema";

const usersPath = "/user/internal";

export const usersApiRequest = {
  ...createAccountApi(usersPath),

  async ownProfile(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(usersPath + "/me/profile", {
      signal,
    });

    return InternalUserSchema.parse(payload);
  },

  async updateOwnProfile(data: UserProfileUpdate & { avatarMediaId?: string }) {
    const { payload } = await http.patch(usersPath + "/me/profile", data);

    return InternalUserSchema.parse(payload);
  },

  async list(signal: AbortSignal, sort?: UserListSort, userIds: string[] = []) {
    const params = new URLSearchParams(sort);

    for (const userId of userIds) {
      params.append("userIds", userId);
    }

    const path = params.size ? `${usersPath}?${params}` : usersPath;
    const { payload } = await http.getAuthenticated(path, { signal });

    return InternalUsersSchema.parse(payload);
  },

  async invite({ roleId, ...form }: InviteUserForm, locale: string) {
    const { payload } = await http.post(usersPath, {
      ...form,
      locale,
      roles: [roleId],
    });

    return UserInvitationResultSchema.parse(payload);
  },

  async updateRole(userId: string, roleId: string) {
    const { payload } = await http.patch(
      `${usersPath}/${encodeURIComponent(userId)}/roles`,
      {
        roles: [roleId],
      },
    );

    return InternalUserSchema.parse(payload);
  },

  async updateRoles(userIds: string[], roleId: string) {
    const { payload } = await http.patch(usersPath + "/bulk/roles", {
      userIds,
      roleId,
    });

    return AccountBatchResultSchema.parse(payload);
  },

  async deleteMany(userIds: string[]) {
    const { payload } = await http.post(usersPath + "/bulk-delete", {
      userIds,
    });

    return AccountBatchResultSchema.parse(payload);
  },
};
