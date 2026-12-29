"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { usePortalContainer } from "@/components/shared/portal-container";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Link } from "@/i18n/navigation";
import { useNotifications } from "../notifications.queries";
import { NotificationList } from "./notification-list";
import { HistoryActions } from "./history-actions";
import { useNotificationEvents } from "../use-notification-events";

function UnreadNotifications({
  userId,
  onOpen,
}: {
  userId: string;
  onOpen: () => void;
}) {
  const notifications = useNotifications(userId, { status: "unread" });

  return (
    <NotificationList
      userId={userId}
      notifications={notifications}
      filtered
      onOpen={onOpen}
    />
  );
}

export function NotificationBell({
  userId,
  dashboard = false,
}: {
  userId: string;
  dashboard?: boolean;
}) {
  const t = useTranslations("notifications");
  const [open, setOpen] = useState(false);

  const portalContainer = usePortalContainer();
  const notifications = useNotifications(userId);
  const count = notifications.data?.unreadCount ?? 0;
  useNotificationEvents(userId);

  return (
    <Popover
      open={open}
      onOpenChange={(open) => {
        setOpen(open);

        if (open) {
          void notifications.refetch({ cancelRefetch: false });
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative size-10"
            aria-label={count ? t("unreadCount", { count }) : t("title")}
          />
        }
      >
        <Bell className="size-5" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -right-0.5 top-0 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        portalContainer={portalContainer}
        className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-1 border-b px-4 py-3">
          <PopoverTitle className="text-base font-semibold">
            {t("title")}
          </PopoverTitle>
          <HistoryActions userId={userId} compact />
        </div>

        <Tabs defaultValue="all">
          <TabsList className="mx-4 mt-3">
            <TabsTrigger value="all">{t("all")}</TabsTrigger>
            <TabsTrigger value="unread">{t("unread")}</TabsTrigger>
          </TabsList>
          <TabsContent
            value="all"
            className="max-h-[min(54dvh,28rem)] overflow-y-auto overscroll-contain"
          >
            <NotificationList
              userId={userId}
              notifications={notifications}
              filtered={false}
              onOpen={() => setOpen(false)}
            />
          </TabsContent>
          <TabsContent
            value="unread"
            className="max-h-[min(54dvh,28rem)] overflow-y-auto overscroll-contain"
          >
            <UnreadNotifications
              userId={userId}
              onOpen={() => setOpen(false)}
            />
          </TabsContent>
        </Tabs>
        <Link
          href={
            dashboard ? "/dashboard/notifications" : "/account/notifications"
          }
          onClick={() => setOpen(false)}
          className="border-t px-4 py-3 text-center font-semibold text-primary hover:bg-muted hover:text-table-action focus-visible:text-table-action"
        >
          {t("viewAll")}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
