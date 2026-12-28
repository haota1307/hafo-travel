import type { useTranslations } from "next-intl";

import { getRoleName } from "@/features/roles/roles-ui";

import {
  isLegacyAuditEvent,
  type AuditCatalogEntry,
  type AuditEvent,
} from "./audit-logs.schema";

export function getAuditActorName(
  { actor }: AuditEvent,
  t: ReturnType<typeof useTranslations<"auditLogs">>,
  fallback?: string,
) {
  const name = actor.displayName?.trim();

  if (name && name !== actor.userId) {
    return name;
  }

  return actor.type === "guest" || actor.type === "system"
    ? t("actorTypes." + actor.type)
    : (fallback ?? t("unknownActor"));
}

export function getAuditTarget(
  event: AuditEvent,
  t: ReturnType<typeof useTranslations<"auditLogs">>,
  roles: ReturnType<typeof useTranslations<"roles">>,
  locale: string,
  entry?: AuditCatalogEntry,
) {
  const { target } = event;
  const label = entry?.labels?.[target.type];
  const key = "targets." + target.type;
  const type = label
    ? locale === "vi"
      ? label.vi
      : label.en
    : t.has(key)
      ? t(key)
      : t("fields.target");
  const name = getAuditTargetName(event, roles, locale);
  const code = target.code?.trim();

  return {
    type,
    name: name && name !== target.id ? name : undefined,
    code: code && code !== target.id ? code : undefined,
  };
}

function getAuditTargetName(
  event: AuditEvent,
  t: ReturnType<typeof useTranslations<"roles">>,
  locale: string,
) {
  if (!isLegacyAuditEvent(event) || event.target.type === "user") {
    const { target } = event;

    return [
      locale === "vi" ? target.displayNameVi : target.displayNameEn,
      target.displayName,
      target.displayNameVi,
      target.displayNameEn,
    ]
      .map((name) => name?.trim())
      .find((name) => name && name !== target.id);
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
