"use client";

import { useTranslations } from "next-intl";
import {
  StatusBadge,
  type StatusBadgeTone,
} from "@/components/shared/status-badge";

import type { InternalUser } from "../users.schema";

const userStatusColors: Record<InternalUser["status"], string> = {
  active:
    "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-300",
  pending:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  locked: "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300",
};

const invitationTones: Record<
  NonNullable<InternalUser["invitationDelivery"]>,
  StatusBadgeTone
> = { pending: "info", sent: "success", failed: "error" };

export function UserStatusBadge({
  status,
  invitationDelivery,
}: {
  status: InternalUser["status"];
  invitationDelivery?: InternalUser["invitationDelivery"];
}) {
  const t = useTranslations("users");
  const activation = (
    <StatusBadge className={userStatusColors[status]}>
      {t(`statuses.${status}`)}
    </StatusBadge>
  );

  if (status === "active" || !invitationDelivery) {
    return activation;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {activation}
      <span role="group" aria-label={t("invitationDelivery.label")}>
        <StatusBadge tone={invitationTones[invitationDelivery]}>
          {t(`invitationDelivery.${invitationDelivery}`)}
        </StatusBadge>
      </span>
    </div>
  );
}
