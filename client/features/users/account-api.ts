import http from "@/lib/http";
import {
  AccountBatchResultSchema,
  InternalUserSchema,
  UserInvitationResultSchema,
  type UserProfileUpdate,
} from "./users.schema";

export function createAccountApi(basePath: string) {
  function accountPath(userId: string) {
    return basePath + "/" + encodeURIComponent(userId);
  }

  return {
    async detail(userId: string, signal: AbortSignal) {
      const { payload } = await http.getAuthenticated(accountPath(userId), {
        signal,
      });

      return InternalUserSchema.parse(payload);
    },

    async resend(userId: string, locale: string) {
      const { payload } = await http.post(`${accountPath(userId)}/invitation`, {
        locale,
      });

      return UserInvitationResultSchema.parse(payload);
    },

    async updateProfile(
      userId: string,
      data: UserProfileUpdate & { avatarMediaId?: string },
    ) {
      const { payload } = await http.patch(accountPath(userId), data);

      return InternalUserSchema.parse(payload);
    },

    async updateStatus(userId: string, locked: boolean) {
      const { payload } = await http.patch(`${accountPath(userId)}/status`, {
        locked,
      });

      return InternalUserSchema.parse(payload);
    },

    async updateStatuses(userIds: string[], locked: boolean) {
      const { payload } = await http.patch(basePath + "/bulk/status", {
        userIds,
        locked,
      });

      return AccountBatchResultSchema.parse(payload);
    },
  };
}
