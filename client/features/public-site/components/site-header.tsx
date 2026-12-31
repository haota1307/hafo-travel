"use client";

import { useEffect, useRef, useState } from "react";
import { CartSheet } from "@/features/cart/components/cart-sheet";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useGetSession } from "@/features/auth/auth.queries";
import type { MediaImage } from "@/features/media/media.schema";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import { PublicButton } from "./public-button";
import { LanguageSwitcher } from "./language-switcher";
import { usePublicPortalContainer } from "./public-experience";
import { SiteMark } from "./site-mark";

export function SiteHeader({
  name,
  logo,
}: {
  name: string;
  logo: MediaImage | null;
}) {
  const t = useTranslations("publicSite");
  const { data: session, isPending } = useGetSession();
  const pathname = usePathname();
  const portalContainer = usePublicPortalContainer();
  const headerRef = useRef<HTMLElement>(null);
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const menuOpen = menuPath === pathname;
  const links = [
    { href: "/retreats", label: t("retreats") },
    { href: "/experiences", label: t("experiences") },
    { href: "/contacts", label: t("contacts") },
  ];
  const accountLinks = session
    ? [
        session.permissions.includes("UI:dashboard")
          ? { href: "/dashboard", label: t("manage") }
          : { href: "/account", label: t("account") },
      ]
    : [
        { href: "/auth/login", label: t("signIn") },
        { href: "/auth/register", label: t("signUp") },
      ];

  useEffect(() => {
    const header = headerRef.current;
    const updateHeader = () =>
      header?.classList.toggle("is-active", window.scrollY > 20);
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });

    return () => window.removeEventListener("scroll", updateHeader);
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const viewport = window.matchMedia("(min-width: 768px)");
    const closeOnResize = () => setMenuPath(null);
    viewport.addEventListener("change", closeOnResize);

    return () => viewport.removeEventListener("change", closeOnResize);
  }, [menuOpen]);

  function navigation(mobile = false) {
    return (
      <nav aria-label={mobile ? t("mobileNavigation") : t("navigation")}>
        <ul className="header-nav">
          {links.map((link) => (
            <li className="header-nav__item" key={link.href}>
              <Link
                href={link.href}
                className="button-sm color-white header-nav__link"
                aria-current={pathname === link.href ? "page" : undefined}
                onClick={() => setMenuPath(null)}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <header
      ref={headerRef}
      className={
        pathname === "/" || pathname === "/retreats"
          ? "header header--on-hero"
          : "header"
      }
    >
      <div className="header__in">
        <Link href="/" className="header__l" aria-label={name}>
          <div className="header-logo">
            {logo ? (
              <Image
                src={logo.url}
                alt=""
                width={logo.width}
                height={logo.height}
                unoptimized
                className="header-logo__image"
              />
            ) : (
              <SiteMark className="header-logo__icon" />
            )}
            <span className="header-logo__title">{name}</span>
          </div>
          <div className="header__dec header__dec--2" />
        </Link>
        <div className="header__actions">
          <div className="header__r">
            {navigation()}
            <div className="header__accent" aria-busy={isPending}>
              {!isPending &&
                accountLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="button-sm color-white"
                  >
                    {link.label}
                  </Link>
                ))}
              <div className="header__dec header__dec--3" />
            </div>
          </div>
          {session && (
            <NotificationBell
              key={`notifications:${session.user.userId}`}
              userId={session.user.userId}
            />
          )}
          <CartSheet key={`cart:${session?.user.userId ?? "guest"}`} />
          <LanguageSwitcher />
          <div className="header__burger">
            <Sheet
              open={menuOpen}
              onOpenChange={(open) => setMenuPath(open ? pathname : null)}
            >
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className="header-menu-trigger"
                    aria-label={t("openMenu")}
                  />
                }
              >
                <Menu />
              </SheetTrigger>
              {portalContainer && (
                <SheetContent
                  portalContainer={portalContainer}
                  className="public-mobile-menu"
                  showCloseButton={false}
                >
                  <SheetHeader>
                    <SheetTitle>{name}</SheetTitle>
                    <SheetDescription className="sr-only">
                      {t("mobileNavigation")}
                    </SheetDescription>
                  </SheetHeader>
                  <SheetClose
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="absolute right-3 top-3"
                        aria-label={t("closeMenu")}
                      />
                    }
                  >
                    <X />
                  </SheetClose>
                  {navigation(true)}
                  {!isPending &&
                    accountLinks.map((link) => (
                      <PublicButton
                        key={link.href}
                        href={link.href}
                        onClick={() => setMenuPath(null)}
                      >
                        {link.label}
                      </PublicButton>
                    ))}
                </SheetContent>
              )}
            </Sheet>
          </div>
        </div>
      </div>
      <div className="header__dec header__dec--1" />
    </header>
  );
}
