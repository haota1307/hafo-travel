import type { useTranslations } from "next-intl";

import { getPagePermissions } from "@/features/dashboard/page-permissions";
import { HttpError } from "@/lib/http";
import { getApiErrorCode } from "@/lib/api-error";

import type { AccountRow, InternalUser } from "./users.schema";

export type UserLabels = ReturnType<typeof useTranslations<"users">>;

export function getUserAccess(permissions: string[]) {
  const access = getPagePermissions("users", permissions);
  const invite = access.canCreate;
  const assign = access.can("user.assign_roles");
  const readRoles = permissions.includes("role.get_all");

  return {
    list: access.canView,
    detail: access.canViewDetails,
    edit: access.can("user.update"),
    delete: access.canDelete,
    invite: invite && assign && readRoles,
    resend: invite && assign,
    assign: assign && readRoles,
  };
}

export type UserAccess = ReturnType<typeof getUserAccess>;

export type UserEditAction = "editProfile" | "changeRole";

export type UserAction =
  | "viewDetails"
  | UserEditAction
  | "lock"
  | "unlock"
  | "delete"
  | "resendInvitation";

export const invitationPollInterval = 5000;

export function isAccountReadDenied(error: unknown) {
  return error instanceof HttpError && [401, 403].includes(error.status);
}

export function hasPendingInvitation(user: AccountRow) {
  return user.status !== "active" && user.invitationDelivery === "pending";
}

export function canResendInvitation(user: AccountRow, now: number) {
  return (
    user.status === "pending" &&
    user.invitationDelivery !== "pending" &&
    (!user.invitationResendAt || Date.parse(user.invitationResendAt) <= now)
  );
}

export function getUserName(
  user: Pick<InternalUser, "fullName"> & { email?: string },
) {
  return user.fullName || user.email || "";
}

export function getUserErrorKey(error: unknown) {
  const code = getApiErrorCode(error);

  if (code === "CUSTOMER_SUPPORT_STAFF_UNAVAILABLE") {
    return "errors.supportStaffUnavailable";
  }

  if (code === "INVITATION_RESEND_UNAVAILABLE") {
    return "errors.invitationResendUnavailable";
  }

  if (error instanceof HttpError) {
    switch (error.status) {
      case 401:
        return "errors.session";
      case 403:
        return "errors.forbidden";
      case 404:
        return "errors.notFound";
      case 409:
        return "errors.changed";
      case 429:
        return "errors.rateLimit";
    }
  }

  return "errors.unavailable";
}
