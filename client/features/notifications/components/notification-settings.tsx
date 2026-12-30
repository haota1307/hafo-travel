"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { usePortalContainer } from "@/components/shared/portal-container";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  useNotificationPreferences,
  useSaveNotificationPreferences,
} from "../notifications.queries";
import type { NotificationPreferences } from "../notifications.schema";

const preferences = [
  "toast",
  "sound",
  "newInquiries",
  "newBookings",
  "reminders",
] as const;

export function NotificationSettings({
  userId,
  dashboard,
}: {
  userId: string;
  dashboard: boolean;
}) {
  const t = useTranslations("notifications");
  const container = usePortalContainer();
  const query = useNotificationPreferences(userId);
  const save = useSaveNotificationPreferences(userId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<NotificationPreferences>();
  const values = draft ?? query.data;

  const dirty = Boolean(
    draft && preferences.some((key) => draft[key] !== query.data?.[key]),
  );
  const { leave, dialog } = useDiscardChanges(open && dirty);

  function close() {
    setDraft(undefined);
    setOpen(false);
  }

  function toggle(next: boolean) {
    if (save.isPending) {
      return;
    }

    if (next) {
      setOpen(true);
    } else {
      leave(close);
    }
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <Button
        variant={dashboard ? "default" : "outline"}
        size={dashboard ? "default" : "sm"}
        onClick={() => toggle(true)}
      >
        <Settings />
        {t("settings.title")}
      </Button>
      {container && (
        <DialogContent portalContainer={container}>
          {dialog}
          <DialogHeader>
            <DialogTitle>{t("settings.title")}</DialogTitle>
            <DialogDescription>{t("settings.description")}</DialogDescription>
          </DialogHeader>
          {values ? (
            <div className="divide-y">
              {preferences.map((key) => (
                <label
                  className="flex cursor-pointer items-center justify-between gap-3 py-3 text-sm font-medium"
                  key={key}
                >
                  {t(`settings.${key}`)}
                  <Switch
                    aria-label={t(`settings.${key}`)}
                    checked={values[key]}
                    disabled={save.isPending}
                    onCheckedChange={(checked) =>
                      setDraft({ ...values, [key]: checked })
                    }
                  />
                </label>
              ))}
              <p className="pt-3 text-sm text-muted-foreground">
                {t("settings.required")}
              </p>
            </div>
          ) : query.isError ? (
            <div role="alert" className="space-y-2">
              <p>{t("settings.loadError")}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void query.refetch()}
              >
                {t("retry")}
              </Button>
            </div>
          ) : (
            <p role="status">{t("settings.loading")}</p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={save.isPending}
              onClick={() => toggle(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              disabled={!dirty || save.isPending}
              onClick={() => {
                if (!draft) {
                  return;
                }

                save.mutate(draft, {
                  onSuccess: close,
                  onError: () => {
                    toast.add({
                      type: "error",
                      title: t("settings.saveError"),
                    });
                  },
                });
              }}
            >
              {t("settings.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
