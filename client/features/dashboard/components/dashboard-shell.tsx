"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { MediaImage } from "@/features/media/media.schema";
import {
  syncCreateActor,
  watchManagedCreateSession,
} from "@/lib/create-idempotency";
import { cn } from "@/lib/utils";
import type { Destination, visibleNavigation } from "../sections";
import { DashboardLayoutProvider } from "./dashboard-layout-context";
import { DashboardSidebar } from "./dashboard-sidebar";
import { DashboardToolbar } from "./dashboard-toolbar";

import {
  DashboardSettingsSheet,
  type DashboardPreferences,
} from "./dashboard-settings-sheet";
import { OwnProfileSheet } from "@/features/users/components/own-profile-sheet";
import type { AccountRow } from "@/features/users/users.schema";

function subscribeSystemTheme(notify: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", notify);

  return () => media.removeEventListener("change", notify);
}

export function DashboardShell({
  destinations,
  navigation,
  siteName,
  logo,
  initialPreferences,
  user,
  sidebarOpen,
  children,
}: {
  destinations: Destination[];
  navigation: ReturnType<typeof visibleNavigation>;
  siteName: string;
  logo: MediaImage | null;
  initialPreferences: DashboardPreferences;
  user: Pick<AccountRow, "fullName" | "email" | "userId" | "avatar">;
  sidebarOpen: boolean;
  children: ReactNode;
}) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [panel, setPanel] = useState<"profile" | "settings" | null>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const systemDark = useSyncExternalStore(
    subscribeSystemTheme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
  const dark =
    preferences.theme === "dark" ||
    (preferences.theme === "system" && systemDark);

  useEffect(() => {
    void syncCreateActor(user.userId);
  }, [user.userId]);
  useEffect(watchManagedCreateSession, []);

  function updatePreferences(changes: Partial<DashboardPreferences>) {
    for (const [key, value] of Object.entries(changes)) {
      document.cookie = `dashboard-${key}=${value}; path=/; max-age=31536000; SameSite=Lax`;
    }

    setPreferences((previous) => ({ ...previous, ...changes }));
  }

  return (
    <div
      ref={setContainer}
      className={cn(
        "dashboard-scope min-h-svh bg-background text-foreground",
        dark ? "dark scheme-dark" : "light scheme-light",
      )}
    >
      <DashboardLayoutProvider
        container={container}
        destinations={destinations}
        navigation={navigation}
      >
        <SidebarProvider defaultOpen={sidebarOpen}>
          <DashboardSidebar
            user={user}
            preferences={preferences}
            onOpen={setPanel}
            siteName={siteName}
            logo={logo}
          />
          <SidebarInset className="@container/content min-w-0">
            <DashboardToolbar
              userId={user.userId}
              dark={dark}
              toggleTheme={() =>
                updatePreferences({ theme: dark ? "light" : "dark" })
              }
            />
            <div className="w-full space-y-6 px-4 py-6 sm:px-5">{children}</div>
          </SidebarInset>
          {panel === "profile" && (
            <OwnProfileSheet
              actorId={user.userId}
              onClose={() => setPanel(null)}
            />
          )}
          {panel === "settings" && (
            <DashboardSettingsSheet
              preferences={preferences}
              onChange={updatePreferences}
              onClose={() => setPanel(null)}
            />
          )}
        </SidebarProvider>
      </DashboardLayoutProvider>
    </div>
  );
}
