import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/vietnamese-400.css";
import "@fontsource/inter/vietnamese-500.css";
import "@fontsource/inter/vietnamese-600.css";
import "@fontsource/inter/vietnamese-700.css";
import { readPageSession } from "@/features/auth/auth.server";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import {
  accessibleCatalogs,
  accessibleDestinations,
  canViewBookingCancellations,
  visibleNavigation,
} from "@/features/dashboard/sections";
import { createSiteIcons } from "@/features/public-site/metadata";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";

export async function generateMetadata(): Promise<Metadata> {
  const [t, { values, favicon }] = await Promise.all([
    getTranslations("dashboard"),
    getPublicSiteSettings(),
  ]);

  return {
    title: `${t("workspace")} · ${values.name}`,
    icons: createSiteIcons(favicon),
    robots: { index: false, follow: false },
  };
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [preferences, session] = await Promise.all([
    cookies(),
    readPageSession(),
  ]);

  if (!session || typeof session === "string") {
    return children;
  }

  const destinations = accessibleDestinations(session.permissions);

  if (!destinations.length) {
    return children;
  }

  const { values, logo } = await getPublicSiteSettings();

  const theme = preferences.get("dashboard-theme")?.value;
  const sidebar = preferences.get("dashboard-sidebar")?.value;

  return (
    <DashboardShell
      destinations={destinations}
      navigation={visibleNavigation(
        destinations,
        canViewBookingCancellations(session.permissions),
        accessibleCatalogs(session.permissions),
      )}
      siteName={values.name}
      logo={logo}
      user={session.user}
      initialPreferences={{
        theme: theme === "dark" || theme === "system" ? theme : "light",
        sidebar:
          sidebar === "floating" || sidebar === "sidebar" ? sidebar : "inset",
        layout:
          preferences.get("dashboard-layout")?.value === "offcanvas"
            ? "offcanvas"
            : "icon",
      }}
      sidebarOpen={preferences.get("sidebar_state")?.value !== "false"}
    >
      {children}
    </DashboardShell>
  );
}
