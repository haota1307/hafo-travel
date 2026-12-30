"use client";

import { requestNavigation } from "@/hooks/use-unsaved-navigation";
import { useContext, useEffect, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { PublicRouteLocalesContext } from "./public-experience";

export function PublishedTourLocales({
  paths,
}: {
  paths: Partial<Record<Locale, string>>;
}) {
  const pathname = usePathname();
  const setRoute = useContext(PublicRouteLocalesContext)?.setRoute;

  useEffect(() => {
    setRoute?.({ pathname, paths });

    return () => setRoute?.(null);
  }, [paths, pathname, setRoute]);

  return null;
}

export function LanguageSwitcher() {
  const t = useTranslations("publicSite.language");
  const locale = useLocale();
  const pathname = usePathname();
  const route = useContext(PublicRouteLocalesContext)?.route;
  const localizedPaths = route?.pathname === pathname ? route.paths : undefined;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function switchLocale(nextLocale: Locale) {
    const nextPath = localizedPaths ? localizedPaths[nextLocale] : pathname;

    if (nextLocale === locale || isPending || nextPath === undefined) {
      return;
    }

    const href = `${nextPath}${window.location.search}${window.location.hash}`;

    requestNavigation(() =>
      startTransition(() => {
        router.replace(href, { locale: nextLocale, scroll: false });
      }),
    );
  }

  return (
    <div
      className="public-language-switch"
      role="group"
      aria-label={t("label")}
      aria-busy={isPending}
    >
      {routing.locales.map((value) => (
        <Button
          key={value}
          variant={value === locale ? "secondary" : "ghost"}
          size="sm"
          lang={value}
          aria-label={t("switchTo", { language: t(value) })}
          aria-pressed={value === locale}
          disabled={
            isPending ||
            (localizedPaths !== undefined &&
              localizedPaths[value] === undefined)
          }
          onClick={() => switchLocale(value)}
        >
          {value.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}
