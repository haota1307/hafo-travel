import { createAccountApi } from "./account-api";
import http from "@/lib/http";

import {
  InternalUserSchema,
  InternalUsersSchema,
  UserInvitationResultSchema,
  type InviteUserForm,
  type UserListSort,
} from "./users.schema";

const usersPath = "/user/internal";

export const usersApiRequest = {
  ...createAccountApi(usersPath),

  async list(signal: AbortSignal, sort?: UserListSort) {
    const path = sort ? `${usersPath}?${new URLSearchParams(sort)}` : usersPath;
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
};
