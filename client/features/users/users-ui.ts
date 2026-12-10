import type { useTranslations } from "next-intl";

import { HttpError } from "@/lib/http";
import { getApiErrorCode } from "@/lib/api-error";

import type { InternalUser } from "./users.schema";

export type UserLabels = ReturnType<typeof useTranslations<"users">>;

export function getUserAccess(permissions: string[]) {
  const invite = permissions.includes("user.create");
  const assign = permissions.includes("user.assign_roles");
  const readRoles = permissions.includes("role.get_all");

  return {
    list: permissions.includes("user.get_all"),
    detail: permissions.includes("user.get_by_id"),
    edit: permissions.includes("user.update"),
    delete: permissions.includes("user.delete"),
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

export function getUserName(
  user: Pick<InternalUser, "firstName" | "lastName"> & { email?: string },
  locale: string,
) {
  const names =
    locale === "vi"
      ? [user.lastName, user.firstName]
      : [user.firstName, user.lastName];

  return names.filter(Boolean).join(" ") || user.email || "";
}

export function getUserErrorKey(error: unknown) {
  if (getApiErrorCode(error) === "CUSTOMER_SUPPORT_STAFF_UNAVAILABLE") {
    return "errors.supportStaffUnavailable";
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
