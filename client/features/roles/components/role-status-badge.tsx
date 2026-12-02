"use client";

import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/shared/status-badge";

import type { RoleStatus } from "../roles.schema";

export function RoleStatusBadge({ status }: { status: RoleStatus }) {
  const t = useTranslations("roles");

  return (
    <StatusBadge
      className={
        status === "active"
          ? "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-300"
          : "border-border bg-muted text-muted-foreground"
      }
    >
      {t(`statuses.${status}`)}
    </StatusBadge>
  );
}
