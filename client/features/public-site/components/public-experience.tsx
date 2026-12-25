"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PortalContainerContext } from "@/components/shared/portal-container";
import { useLocale } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { mountReveals } from "./public-reveal";
import { mountSectionNavigation } from "./public-section-navigation";

type RouteLocales = {
  pathname: string;
  paths: Partial<Record<Locale, string>>;
};
export const PublicRouteLocalesContext = createContext<{
  route: RouteLocales | null;
  setRoute: (route: RouteLocales | null) => void;
} | null>(null);

export function usePublicPortalContainer() {
  return useContext(PortalContainerContext);
}

export function PublicExperience({ children }: { children: ReactNode }) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [route, setRoute] = useState<RouteLocales | null>(null);
  const routeLocales = useMemo(() => ({ route, setRoute }), [route]);
  const pathname = usePathname();
  const locale = useLocale();

  useEffect(() => {
    if (!root) {
      return;
    }

    const element = root;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cleanup = [
      mountReveals(element, reducedMotion),
      mountSectionNavigation(element, reducedMotion),
    ];

    return () => {
      for (const dispose of cleanup) {
        dispose();
      }
    };
  }, [root, pathname, locale]);

  return (
    <PortalContainerContext.Provider value={root}>
      <PublicRouteLocalesContext.Provider value={routeLocales}>
        <div ref={setRoot} className="public-site" data-public-page={pathname}>
          {children}
        </div>
      </PublicRouteLocalesContext.Provider>
    </PortalContainerContext.Provider>
  );
}
