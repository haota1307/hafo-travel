import type { useTranslations } from "next-intl";

import { getRoleName } from "@/features/roles/roles-ui";

import type { AuditEvent } from "./audit-logs.schema";

export const auditDateFormat = {
  dateStyle: "medium",
  timeStyle: "short",
} as const;

export function getAuditTargetName(
  event: AuditEvent,
  t: ReturnType<typeof useTranslations<"roles">>,
  locale: string,
) {
  const { action, target, changes } = event;

  if (target.type === "user") {
    return target.displayName?.trim();
  }

  const snapshot =
    action === "role.create"
      ? changes.roleCreated
      : action === "role.delete"
        ? changes.roleDeleted
        : undefined;
  const updated = action === "role.update" ? changes.roleUpdated : undefined;

  return getRoleName(
    {
      name: snapshot?.name ?? updated?.name?.after ?? "",
      displayName:
        target.displayName ||
        snapshot?.displayName ||
        updated?.displayName?.after,
      displayNameVi:
        target.displayNameVi ||
        snapshot?.displayNameVi ||
        updated?.displayNameVi?.after,
      displayNameEn:
        target.displayNameEn ||
        snapshot?.displayNameEn ||
        updated?.displayNameEn?.after,
    },
    t,
    locale,
  );
}
