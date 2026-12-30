"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { toast } from "@/components/ui/toast";
import { authApiRequest } from "@/features/auth/auth.api";
import { watchManagedCreateSession } from "@/lib/create-idempotency";
import {
  notificationContent,
  useNotificationNavigation,
} from "./notifications-ui";
import {
  notificationQueryKeys,
  useNotificationPreferences,
  useUpdateNotificationHistory,
} from "./notifications.queries";
import type {
  NotificationItem,
  NotificationPreferences,
} from "./notifications.schema";

function playSound() {
  if (typeof AudioContext === "undefined") {
    return;
  }

  const context = new AudioContext();

  if (context.state === "suspended") {
    void context.resume().catch(() => context.close());
    window.setTimeout(() => {
      if (context.state === "suspended") {
        void context.close();
      }
    }, 500);
  }

  const tone = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  tone.frequency.value = 740;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.08, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
  tone.connect(gain).connect(context.destination);
  tone.onended = () => void context.close();
  tone.start(start);
  tone.stop(start + 0.23);
}

function showOnce(userId: string, show: () => void) {
  const key = "notification-toast:" + userId;

  function claim() {
    if (document.visibilityState !== "visible") {
      return;
    }

    try {
      const now = Date.now();

      if (now - Number(localStorage.getItem(key)) < 5000) {
        return;
      }

      localStorage.setItem(key, String(now));
    } catch {
      if (!document.hasFocus()) {
        return;
      }
    }

    show();
  }

  if (navigator.locks) {
    void navigator.locks.request(key, claim);
  } else {
    claim();
  }
}

export function useNotificationEvents(userId: string) {
  const client = useQueryClient();
  const navigateToTarget = useNotificationNavigation(userId);
  const t = useTranslations("notifications");
  const locale = useLocale();
  const { mutate } = useUpdateNotificationHistory(userId);
  useNotificationPreferences(userId);
  const display = useEffectEvent((item: NotificationItem) => {
    const { title, description } = notificationContent(item, t, locale);
    const id = toast.add({
      title,
      description,
      timeout: 5000,
      actionProps: {
        children: t("details"),
        onClick: () => {
          toast.close(id);
          mutate(
            { action: "read", id: item.id },
            {
              onError: () =>
                toast.add({ type: "error", title: t("readError") }),
              onSettled: () => navigateToTarget(item),
            },
          );
        },
      },
    });

    return id;
  });

  useEffect(() => {
    const queryKey = notificationQueryKeys.list(userId);
    const controller = new AbortController();
    let source: EventSource | undefined;
    let polling: number | undefined;
    let reconnect: number | undefined;
    let toastId: string | undefined;
    let ready = false;

    function stop() {
      controller.abort();
      source?.close();
      window.clearInterval(polling);
      window.clearTimeout(reconnect);

      if (toastId) {
        toast.close(toastId);
      }
    }

    function sessionChanged() {
      stop();
      client.removeQueries({ queryKey });
      window.location.reload();
    }

    async function refresh(createdId?: string) {
      await client.invalidateQueries({ queryKey });

      if (!createdId || !ready || controller.signal.aborted) {
        return;
      }

      const latest = client.getQueryState<{ items: NotificationItem[] }>([
        ...queryKey,
        {},
      ]);
      const item = latest?.data?.items.find((entry) => entry.id === createdId);

      if (latest?.status === "success" && item && !item.readAt) {
        const preferences = client.getQueryData<NotificationPreferences>(
          notificationQueryKeys.preferences(userId),
        );

        if (!preferences?.sound && !preferences?.toast) {
          return;
        }

        showOnce(userId, () => {
          if (controller.signal.aborted) {
            return;
          }
          if (preferences.toast) {
            toastId = display(item);
          }
          if (preferences.sound) {
            playSound();
          }
        });
      }
    }

    function fallback() {
      ready = false;
      polling ??= window.setInterval(() => void refresh(), 30000);
    }

    async function retry() {
      try {
        const session = await authApiRequest.session(controller.signal);

        if (controller.signal.aborted) {
          return;
        }
        if (session?.user.userId !== userId) {
          sessionChanged();

          return;
        }

        connect();
      } catch {
        if (!controller.signal.aborted) {
          reconnect = window.setTimeout(retry, 10000);
        }
      }
    }

    function connect() {
      if (typeof EventSource === "undefined") {
        return;
      }

      source = new EventSource("/api/backend/notifications/events");
      source.addEventListener("ready", (event) => {
        if (JSON.parse(event.data).userId !== userId) {
          sessionChanged();

          return;
        }

        ready = true;
        window.clearInterval(polling);
        polling = undefined;
        void refresh();
      });
      source.addEventListener("notifications-changed", (event) => {
        void refresh(JSON.parse(event.data).createdId);
      });
      source.addEventListener("unavailable", fallback);
      source.onerror = () => {
        fallback();

        if (source?.readyState === EventSource.CLOSED) {
          reconnect = window.setTimeout(retry, 5000);
        }
      };
    }

    const unwatch = watchManagedCreateSession(sessionChanged);
    fallback();
    connect();

    return () => {
      unwatch();
      stop();
    };
  }, [client, userId]);
}
