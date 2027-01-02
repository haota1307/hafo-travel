import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronRight,
  type LucideIcon,
  UserRound,
  UsersRound,
  Settings,
  LogOut,
  ChevronsUpDown,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from "@/components/ui/sidebar";
import type { MediaImage } from "@/features/media/media.schema";
import { publicSiteConfig } from "@/features/public-site/site.config";
import { Link, usePathname } from "@/i18n/navigation";
import { getPathname } from "@/i18n/navigation";
import { useLogout } from "@/features/auth/auth.queries";
import { toast } from "@/components/ui/toast";
import { ProfileAvatar } from "@/features/users/components/profile-avatar";
import { getUserName } from "@/features/users/users-ui";
import type { AccountRow } from "@/features/users/users.schema";
import type { DashboardPreferences } from "./dashboard-settings-sheet";
import { cn } from "@/lib/utils";
import {
  dashboardPath,
  isCatalogPage,
  isKnowledgePage,
  knowledgePages,
  navigationIcon,
  navigationPath,
} from "../sections";
import { useDashboardLayout } from "./dashboard-layout-context";

type AccountPage = "users" | "customers";

function isAccountPage(page: string): page is AccountPage {
  return page === "users" || page === "customers";
}

function SidebarSubmenu({
  label,
  icon: Icon,
  items,
  pathname,
}: {
  label: string;
  icon: LucideIcon;
  items: { href: string; label: string }[];
  pathname: string;
}) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { container } = useDashboardLayout();
  const active = items.some(({ href }) => href === pathname);
  const button = (
    <SidebarMenuButton
      isActive={active}
      aria-label={label}
      className="group/submenu"
    >
      <Icon />
      <span>{label}</span>
      <ChevronRight className="ms-auto transition-transform group-aria-expanded/submenu:rotate-90" />
    </SidebarMenuButton>
  );

  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={button} />
          {container && (
            <DropdownMenuContent
              portalContainer={container}
              side="right"
              align="start"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel>{label}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {items.map(({ href, label }) => (
                  <DropdownMenuItem
                    key={href}
                    render={<Link href={href} />}
                    aria-current={pathname === href ? "page" : undefined}
                    className="aria-[current=page]:bg-accent"
                  >
                    {label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          )}
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <Collapsible key={pathname} defaultOpen={active}>
        <CollapsibleTrigger render={button} />
        <CollapsibleContent>
          <SidebarMenuSub>
            {items.map(({ href, label }) => (
              <SidebarMenuSubItem key={href}>
                <SidebarMenuSubButton
                  render={<Link href={href} />}
                  isActive={href === pathname}
                  aria-current={href === pathname ? "page" : undefined}
                  onClick={() => setOpenMobile(false)}
                >
                  <span>{label}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}

export function DashboardSidebar({
  siteName,
  logo,
  user,
  preferences,
  onOpen,
}: {
  siteName: string;
  logo: MediaImage | null;
  user: Pick<AccountRow, "userId" | "fullName" | "email" | "avatar">;
  preferences: DashboardPreferences;
  onOpen: (panel: "profile" | "settings") => void;
}) {
  const t = useTranslations("dashboard");
  const catalogs = useTranslations("catalogs.tabs");
  const knowledge = useTranslations("Knowledge");
  const auth = useTranslations("auth");
  const pathname = usePathname();
  const { container, destinations, navigation } = useDashboardLayout();
  const { isMobile, setOpenMobile } = useSidebar();
  const locale = useLocale();
  const common = useTranslations("dashboardCommon");
  const logout = useLogout();
  const name = getUserName(user);
  const identity = (
    <>
      <ProfileAvatar image={user.avatar} />
      <span className="min-w-0 text-start">
        <strong className="block truncate text-sm">{name}</strong>
        <span className="block truncate text-xs">{user.email}</span>
      </span>
    </>
  );

  function openPanel(panel: "profile" | "settings") {
    setOpenMobile(false);
    onOpen(panel);
  }

  return (
    <Sidebar
      variant={preferences.sidebar}
      collapsible={preferences.layout}
      portalContainer={container}
    >
      <SidebarHeader className="mb-2">
        <Link
          href={dashboardPath(destinations[0])}
          onClick={() => setOpenMobile(false)}
          className="flex h-14 items-center gap-2.5 rounded-lg px-2 group-data-[collapsible=icon]:px-0"
          aria-label={siteName}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent">
            <Image
              src={logo?.url ?? publicSiteConfig.brand.icon}
              alt=""
              width={logo?.width ?? 28}
              height={logo?.height ?? 28}
              unoptimized={Boolean(logo)}
              className={cn(
                "size-7 object-contain",
                !logo && "dark:brightness-0 dark:invert",
              )}
            />
          </span>
          <span className="min-w-0 group-data-[collapsible=icon]:hidden">
            <strong className="block truncate text-sm">{siteName}</strong>
            <span className="text-xs text-muted-foreground">
              {t("workspace")}
            </span>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {navigation.map((group) => (
          <SidebarGroup key={group.label ?? group.pages[0]} className="py-1">
            {group.label && (
              <SidebarGroupLabel className="uppercase">
                {t(group.label)}
              </SidebarGroupLabel>
            )}
            <SidebarMenu className="gap-1">
              {group.pages.map((section) => {
                if (isKnowledgePage(section)) {
                  return section === knowledgePages[0] ? (
                    <SidebarSubmenu
                      key="knowledge"
                      label={t("nav.knowledge")}
                      icon={navigationIcon("knowledge")}
                      items={knowledgePages.map((page) => ({
                        href: navigationPath(page),
                        label: knowledge(page),
                      }))}
                      pathname={pathname}
                    />
                  ) : null;
                }

                if (isCatalogPage(section)) {
                  const pages = group.pages.filter(isCatalogPage);

                  return section === pages[0] ? (
                    <SidebarSubmenu
                      key="catalogs"
                      label={t("nav.catalogs")}
                      icon={navigationIcon("catalogs")}
                      items={pages.map((page) => ({
                        href: navigationPath(page),
                        label: catalogs(page),
                      }))}
                      pathname={pathname}
                    />
                  ) : null;
                }

                if (isAccountPage(section)) {
                  const pages = group.pages.filter(isAccountPage);

                  return section === pages[0] ? (
                    <SidebarSubmenu
                      key="accounts"
                      label={t("nav.accounts")}
                      icon={UsersRound}
                      items={pages.map((page) => ({
                        href: dashboardPath(page),
                        label: t(
                          page === "users"
                            ? "nav.internal"
                            : "nav.customerMenu",
                        ),
                      }))}
                      pathname={pathname}
                    />
                  ) : null;
                }

                const Icon = navigationIcon(section);
                const href = navigationPath(section);
                const active = href === pathname;
                const label = t(`nav.${section}`);

                return (
                  <SidebarMenuItem key={section}>
                    <SidebarMenuButton
                      render={<Link href={href} />}
                      isActive={active}
                      aria-current={active ? "page" : undefined}
                      tooltip={{ children: label, portalContainer: container }}
                      aria-label={label}
                      onClick={() => setOpenMobile(false)}
                    >
                      <Icon />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size="lg"
                    className="group-data-[collapsible=icon]:p-0!"
                    aria-label={auth("account")}
                    tooltip={{
                      children: auth("account"),
                      portalContainer: container,
                    }}
                  />
                }
              >
                {identity}
                <ChevronsUpDown className="ms-auto" />
              </DropdownMenuTrigger>
              {container && (
                <DropdownMenuContent
                  portalContainer={container}
                  side={isMobile ? "top" : "right"}
                  align="end"
                  className="min-w-56"
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="flex items-center gap-2 text-foreground">
                      {identity}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => openPanel("profile")}>
                      <UserRound />
                      {t("accountInformation")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openPanel("settings")}>
                      <Settings />
                      {common("settings")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={logout.isPending}
                      onClick={() =>
                        logout.mutate(undefined, {
                          onSuccess: () =>
                            window.location.replace(
                              getPathname({ locale, href: "/" }),
                            ),
                          onError: () =>
                            toast.add({
                              type: "error",
                              title: auth("unavailable"),
                            }),
                        })
                      }
                    >
                      <LogOut />
                      {auth("signOut")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              )}
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
