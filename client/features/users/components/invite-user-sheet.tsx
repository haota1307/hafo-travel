"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
} from "@/features/dashboard/components/dashboard-sheet";
import { useTranslations } from "next-intl";

import { useInviteUser } from "../users.queries";
import { InviteUserForm } from "./user-forms";

export function InviteUserSheet({
  actorId,
  onClose,
}: {
  actorId: string;
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const mutation = useInviteUser(actorId);

  return (
    <DashboardSheet onClose={onClose} pending={mutation.isPending}>
      <DashboardSheetHeader
        title={t("invite")}
        description={t("inviteDescription")}
      />
      <DashboardSheetBody>
        <InviteUserForm
          actorId={actorId}
          mutation={mutation}
          onDone={onClose}
          onCancel={onClose}
        />
      </DashboardSheetBody>
    </DashboardSheet>
  );
}
