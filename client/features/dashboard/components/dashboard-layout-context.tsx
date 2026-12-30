"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PortalContainerContext } from "@/components/shared/portal-container";
import type { visibleNavigation, Destination } from "../sections";

type DashboardLayoutContextValue = {
  destinations: Destination[];
  navigation: ReturnType<typeof visibleNavigation>;
  container: HTMLDivElement | null;
};

const DashboardLayoutContext =
  createContext<DashboardLayoutContextValue | null>(null);

export function DashboardLayoutProvider({
  destinations,
  navigation,
  container,
  children,
}: {
  destinations: Destination[];
  navigation: DashboardLayoutContextValue["navigation"];
  container: HTMLDivElement | null;
  children: ReactNode;
}) {
  return (
    <DashboardLayoutContext.Provider
      value={{
        destinations,
        navigation,
        container,
      }}
    >
      <PortalContainerContext.Provider value={container}>
        {children}
      </PortalContainerContext.Provider>
    </DashboardLayoutContext.Provider>
  );
}

export function useDashboardLayout() {
  const context = useContext(DashboardLayoutContext);

  if (!context) {
    throw new Error("Dashboard layout provider is missing.");
  }

  return context;
}
