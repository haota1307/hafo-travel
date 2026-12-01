import Image from "next/image";
import { useTranslations } from "next-intl";
import { ChevronRight, UserRound, UsersRound } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { dashboardPath, sectionIcons } from "../sections";
import { useDashboardLayout } from "./dashboard-layout-context";

type AccountPage = "users" | "customers";

function isAccountPage(page: string): page is AccountPage {
  return page === "users" || page === "customers";
}

function AccountsMenu({
  pages,
  pathname,
}: {
  pages: AccountPage[];
  pathname: string;
}) {
  const t = useTranslations("dashboard.nav");
  const { state, isMobile, setOpenMobile } = useSidebar();
  const { container } = useDashboardLayout();
  const active = pages.some((page) => dashboardPath(page) === pathname);
  const label = t("accounts");
  const button = (
    <SidebarMenuButton
      isActive={active}
      aria-label={label}
      className="group/accounts"
    >
      <UsersRound />
      <span>{label}</span>
      <ChevronRight className="ms-auto transition-transform group-aria-expanded/accounts:rotate-90" />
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
                {pages.map((page) => {
                  const href = dashboardPath(page);

                  return (
                    <DropdownMenuItem
                      key={page}
                      render={<Link href={href} />}
                      aria-current={pathname === href ? "page" : undefined}
                      className="aria-[current=page]:bg-accent"
                    >
                      {t(page === "users" ? "internal" : "customerMenu")}
                    </DropdownMenuItem>
                  );
                })}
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
            {pages.map((page) => {
              const href = dashboardPath(page);

              return (
                <SidebarMenuSubItem key={page}>
                  <SidebarMenuSubButton
                    render={<Link href={href} />}
                    isActive={href === pathname}
                    aria-current={href === pathname ? "page" : undefined}
                    onClick={() => setOpenMobile(false)}
                  >
                    <span>
                      {t(page === "users" ? "internal" : "customerMenu")}
                    </span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}

export function DashboardSidebar({
  siteName,
  logo,
}: {
  siteName: string;
  logo: MediaImage | null;
}) {
  const t = useTranslations("dashboard");
  const auth = useTranslations("auth");
  const pathname = usePathname();
  const { container, destinations, navigation } = useDashboardLayout();
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar variant="inset" collapsible="icon" portalContainer={container}>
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
      <SidebarContent className="gap-2">
        {navigation.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{t(group.label)}</SidebarGroupLabel>
            <SidebarMenu className="gap-1">
              {group.pages.map((section) => {
                if (isAccountPage(section)) {
                  const pages = group.pages.filter(isAccountPage);

                  return section === pages[0] ? (
                    <AccountsMenu
                      key="accounts"
                      pages={pages}
                      pathname={pathname}
                    />
                  ) : null;
                }

                const Icon = sectionIcons[section];
                const href = dashboardPath(section);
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
            <SidebarMenuButton
              render={<Link href="/account" />}
              aria-label={auth("account")}
              tooltip={{
                children: auth("account"),
                portalContainer: container,
              }}
            >
              <UserRound />
              <span>{auth("account")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
