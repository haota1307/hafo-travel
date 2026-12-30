"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { usePortalContainer } from "@/components/shared/portal-container";
import { statusToneStyles } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { formatDateTime, formatTime } from "@/lib/format-date-time";
import {
  notificationContent,
  useNotificationNavigation,
} from "../notifications-ui";
import {
  useUpdateNotificationHistory,
  type useNotifications,
} from "../notifications.queries";
import type { NotificationItem } from "../notifications.schema";

const priorityTones = {
  NORMAL: "info",
  ATTENTION: "warning",
  URGENT: "error",
} as const;

export function NotificationIcon({
  item,
  showUnread = true,
}: {
  item: NotificationItem;
  showUnread?: boolean;
}) {
  const t = useTranslations("notifications");
  const { Icon } = notificationContent(item, t, useLocale());
  const priority = t(`priorities.${item.priority}`);

  return (
    <span className="relative order-first shrink-0">
      <LabeledTooltip label={priority}>
        <span
          role="img"
          aria-label={priority}
          className={`grid size-8 place-items-center rounded-full ${statusToneStyles[priorityTones[item.priority]]}`}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </LabeledTooltip>
      {showUnread && !item.readAt && (
        <span className="absolute end-0 top-0 size-2 rounded-full bg-emerald-500 ring-2 ring-background">
          <span className="sr-only">{t("unread")}</span>
        </span>
      )}
    </span>
  );
}

export function NotificationDetails({ item }: { item: NotificationItem }) {
  const t = useTranslations("notifications");
  const { description } = notificationContent(item, t, useLocale());
  const work = "workStatus" in item.data ? item.data : undefined;

  return (
    <>
      <span className="wrap-anywhere">{description}</span>
      {work?.workStatus && (
        <span className="text-xs font-medium wrap-anywhere text-muted-foreground">
          {[
            t(`work.${work.workStatus}`),
            work.workChangedBy,
            work.workChangedAt && formatDateTime(work.workChangedAt),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
    </>
  );
}

function NotificationContent({ item }: { item: NotificationItem }) {
  const t = useTranslations("notifications");
  const { title } = notificationContent(item, t, useLocale());

  return (
    <>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-baseline justify-between gap-1.5">
          <span
            className={
              item.readAt
                ? "font-medium wrap-anywhere"
                : "font-semibold wrap-anywhere"
            }
          >
            {title}
          </span>
          <LabeledTooltip label={formatDateTime(item.occurredAt)}>
            <time
              className="shrink-0 text-xs text-muted-foreground tabular-nums"
              dateTime={item.occurredAt}
            >
              {formatTime(item.occurredAt)}
            </time>
          </LabeledTooltip>
        </span>

        <span className="grid gap-0.5 text-xs text-muted-foreground">
          <NotificationDetails item={item} />
        </span>
      </span>
      <NotificationIcon item={item} />
    </>
  );
}

export function useNotificationActions(userId: string, onOpen?: () => void) {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const navigateToTarget = useNotificationNavigation(userId);
  const container = usePortalContainer();
  const update = useUpdateNotificationHistory(userId);

  function openNotification(item: NotificationItem) {
    const navigate = () => {
      onOpen?.();
      void navigateToTarget(item);
    };

    if (item.readAt) {
      navigate();

      return;
    }

    update.mutate(
      { action: "read", id: item.id },
      {
        onError: () => toast.add({ type: "error", title: t("readError") }),
        onSettled: navigate,
      },
    );
  }

  function renderActions(item: NotificationItem) {
    return (
      <DataTableRowActionsMenu<"read" | "unread" | "delete">
        container={container}
        label={t("actions", {
          title: notificationContent(item, t, locale).title,
        })}
        actions={[
          ...("workStatus" in item.data && item.data.workStatus
            ? []
            : [
                {
                  id: item.readAt ? ("unread" as const) : ("read" as const),
                  label: t(item.readAt ? "markUnread" : "markRead"),
                  disabled: update.isPending,
                },
              ]),
          {
            id: "delete",
            label: t("delete"),
            destructive: true,
            disabled: update.isPending,
          },
        ]}
        onAction={(action) =>
          update.mutate(
            { action, id: item.id },
            {
              onError: () =>
                toast.add({ type: "error", title: t("updateError") }),
            },
          )
        }
      />
    );
  }

  return { openNotification, renderActions, isPending: update.isPending };
}

export function NotificationListState({
  notifications,
  filtered,
}: {
  notifications: ReturnType<typeof useNotifications>;
  filtered: boolean;
}) {
  const t = useTranslations("notifications");

  if (notifications.isPending) {
    return (
      <p role="status" className="p-6 text-center text-muted-foreground">
        {t("loading")}
      </p>
    );
  }

  if (notifications.isError) {
    return (
      <div className="grid justify-items-center gap-3 p-6">
        <p role="alert">{t("loadError")}</p>
        <Button
          variant="outline"
          size="sm"
          disabled={notifications.isFetching}
          onClick={() => void notifications.refetch()}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }

  return (
    <p className="p-6 text-center text-muted-foreground">
      {t(filtered ? "noResults" : "empty")}
    </p>
  );
}

export function NotificationList({
  userId,
  notifications,
  filtered,
  onOpen,
}: {
  userId: string;
  notifications: ReturnType<typeof useNotifications>;
  filtered: boolean;
  onOpen?: () => void;
}) {
  const formatter = useFormatter();
  const { openNotification, renderActions, isPending } = useNotificationActions(
    userId,
    onOpen,
  );

  if (!notifications.isSuccess || !notifications.data.items.length) {
    return (
      <NotificationListState
        notifications={notifications}
        filtered={filtered}
      />
    );
  }

  const groups = Map.groupBy(notifications.data.items, (item) =>
    formatter.dateTime(new Date(item.occurredAt), {
      dateStyle: "long",
      timeZone: "Asia/Ho_Chi_Minh",
    }),
  );

  return Array.from(groups, ([day, items]) => (
    <section key={day}>
      <h2 className="bg-muted/60 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
        {day}
      </h2>
      <ul className="divide-y">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center pe-1 transition-colors hover:bg-muted focus-within:bg-muted dark:hover:bg-muted/60"
          >
            <Button
              variant="ghost"
              className="h-auto min-w-0 flex-1 gap-2 rounded-none py-2 ps-3 pe-1 text-left font-normal whitespace-normal hover:bg-transparent focus-visible:ring-inset dark:hover:bg-transparent"
              disabled={isPending}
              onClick={() => openNotification(item)}
            >
              <NotificationContent item={item} />
            </Button>
            {renderActions(item)}
          </li>
        ))}
      </ul>
    </section>
  ));
}
