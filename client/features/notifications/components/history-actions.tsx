"use client";

import { CheckCheck, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { usePortalContainer } from "@/components/shared/portal-container";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useUpdateNotificationHistory } from "../notifications.queries";
import { NotificationSettings } from "./notification-settings";

export function HistoryActions({
  userId,
  compact = false,
  dashboard = false,
}: {
  userId: string;
  compact?: boolean;
  dashboard?: boolean;
}) {
  const t = useTranslations("notifications");
  const container = usePortalContainer();
  const [confirm, setConfirm] = useState(false);
  const update = useUpdateNotificationHistory(userId);

  function apply(action: "readAll" | "deleteRead") {
    update.mutate(
      { action },
      {
        onSuccess: () => setConfirm(false),
        onError: () => toast.add({ type: "error", title: t("updateError") }),
      },
    );
  }

  return (
    <div
      className={dashboard ? "flex flex-wrap gap-2" : "flex flex-wrap gap-1"}
    >
      <Button
        variant={compact ? "ghost" : "outline"}
        size={compact ? "xs" : dashboard ? "default" : "sm"}
        disabled={update.isPending}
        onClick={() => apply("readAll")}
      >
        {dashboard && <CheckCheck />}
        {t("readAll")}
      </Button>
      {!compact && (
        <Button
          variant={dashboard ? "outline" : "ghost"}
          size={dashboard ? "default" : "sm"}
          className="text-destructive"
          disabled={update.isPending}
          onClick={() => setConfirm(true)}
        >
          {dashboard && <Trash2 />}
          {t("deleteRead")}
        </Button>
      )}
      {!compact && (
        <NotificationSettings userId={userId} dashboard={dashboard} />
      )}
      {confirm && (
        <ConfirmDialog
          portalContainer={container}
          title={t("confirmDelete")}
          description={t("confirmDescription")}
          cancelLabel={t("cancel")}
          confirmLabel={t("delete")}
          confirmVariant="destructive"
          pending={update.isPending}
          onCancel={() => setConfirm(false)}
          onConfirm={() => apply("deleteRead")}
        />
      )}
    </div>
  );
}
