"use client";

import { useContext, useEffect, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { PublicRouteLocalesContext } from "./public-experience";

export function PublishedTourLocales({ locales }: { locales: Locale[] }) {
  const pathname = usePathname();
  const setRoute = useContext(PublicRouteLocalesContext)?.setRoute;

  useEffect(() => {
    setRoute?.({ pathname, locales });

    return () => setRoute?.(null);
  }, [locales, pathname, setRoute]);

  return null;
}

export function LanguageSwitcher() {
  const t = useTranslations("publicSite.language");
  const locale = useLocale();
  const pathname = usePathname();
  const route = useContext(PublicRouteLocalesContext)?.route;
  const availableLocales =
    route?.pathname === pathname ? route.locales : routing.locales;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function switchLocale(nextLocale: Locale) {
    if (nextLocale === locale || isPending) {
      return;
    }

    const href = `${pathname}${window.location.search}${window.location.hash}`;

    startTransition(() => {
      router.replace(href, { locale: nextLocale, scroll: false });
    });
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
          disabled={isPending || !availableLocales.includes(value)}
          onClick={() => switchLocale(value)}
        >
          {value.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}
