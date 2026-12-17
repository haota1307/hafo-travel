import type { useTranslations } from "next-intl";

import { getRoleName } from "@/features/roles/roles-ui";

import { isLegacyAuditEvent, type AuditEvent } from "./audit-logs.schema";

export function getAuditActorName(
  { actor }: AuditEvent,
  t: ReturnType<typeof useTranslations<"auditLogs">>,
) {
  if (actor.displayName?.trim()) {
    return actor.displayName.trim();
  }

  return actor.type === "guest" || actor.type === "system"
    ? t("actorTypes." + actor.type)
    : actor.userId?.trim() || t("unknownActor");
}

export function getAuditTargetName(
  event: AuditEvent,
  t: ReturnType<typeof useTranslations<"roles">>,
  locale: string,
) {
  if (!isLegacyAuditEvent(event) || event.target.type === "user") {
    const { target } = event;

    return (
      (locale === "vi" ? target.displayNameVi : target.displayNameEn) ||
      target.displayName ||
      target.displayNameVi ||
      target.displayNameEn ||
      target.code ||
      target.id
    ).trim();
  }

  const { action, target, changes } = event;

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
