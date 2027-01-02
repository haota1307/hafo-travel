import { requestNavigation } from "@/hooks/use-unsaved-navigation";
import { useLocale, useTranslations } from "next-intl";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { usePathname, useRouter } from "@/i18n/navigation";
import { DashboardSheet } from "./dashboard-sheet";
import { IconThemeSystem } from "@/components/shared/appearance/icon-theme-system";
import { IconThemeLight } from "@/components/shared/appearance/icon-theme-light";
import { IconThemeDark } from "@/components/shared/appearance/icon-theme-dark";
import { IconSidebarInset } from "@/components/shared/appearance/icon-sidebar-inset";
import { IconSidebarFloating } from "@/components/shared/appearance/icon-sidebar-floating";
import { IconSidebarSidebar } from "@/components/shared/appearance/icon-sidebar-sidebar";
import { IconLayoutDefault } from "@/components/shared/appearance/icon-layout-default";
import { IconLayoutCompact } from "@/components/shared/appearance/icon-layout-compact";
import { IconLayoutFull } from "@/components/shared/appearance/icon-layout-full";

const choices = {
  theme: [
    ["system", IconThemeSystem],
    ["light", IconThemeLight],
    ["dark", IconThemeDark],
  ],
  sidebar: [
    ["inset", IconSidebarInset],
    ["floating", IconSidebarFloating],
    ["sidebar", IconSidebarSidebar],
  ],
  layout: [
    ["default", IconLayoutDefault],
    ["compact", IconLayoutCompact],
    ["fullLayout", IconLayoutFull],
  ],
} as const;

export type DashboardPreferences = {
  theme: "system" | "light" | "dark";
  sidebar: "inset" | "floating" | "sidebar";
  layout: "icon" | "offcanvas";
};

export function DashboardSettingsSheet({
  preferences,
  onChange,
  onClose,
}: {
  preferences: DashboardPreferences;
  onChange: (changes: Partial<DashboardPreferences>) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboardCommon");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { open, setOpen } = useSidebar();
  const layout = open
    ? "default"
    : preferences.layout === "icon"
      ? "compact"
      : "fullLayout";

  return (
    <DashboardSheet onClose={onClose}>
      <SheetHeader>
        <SheetTitle>{t("settings")}</SheetTitle>
        <SheetDescription>
          {t("adjustTheAppearanceAndLayoutToSuitYourPreferences")}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-6 px-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">
            {t("language")}
          </legend>
          <div className="flex gap-2">
            {(["vi", "en"] as const).map((lang) => (
              <Button
                key={lang}
                variant={locale === lang ? "default" : "outline"}
                aria-pressed={locale === lang}
                onClick={() =>
                  locale !== lang &&
                  requestNavigation(() =>
                    router.replace(
                      pathname + window.location.search + window.location.hash,
                      { locale: lang, scroll: false },
                    ),
                  )
                }
              >
                {lang === "vi" ? "Tiếng Việt" : "English"}
              </Button>
            ))}
          </div>
        </fieldset>
        {(["theme", "sidebar", "layout"] as const).map((group) => (
          <fieldset
            key={group}
            className={group === "theme" ? "" : "max-md:hidden"}
          >
            <legend className="mb-2 text-sm font-semibold">{t(group)}</legend>
            <div className="grid grid-cols-3 gap-4">
              {choices[group].map(([value, Icon]) => {
                const checked =
                  value === (group === "layout" ? layout : preferences[group]);

                return (
                  <label
                    key={value}
                    data-state={checked ? "checked" : "unchecked"}
                    className="group cursor-pointer text-center text-xs"
                  >
                    <input
                      className="peer sr-only"
                      type="radio"
                      name={group}
                      checked={checked}
                      onChange={() => {
                        if (
                          value === "system" ||
                          value === "light" ||
                          value === "dark"
                        ) {
                          onChange({ theme: value });
                        } else if (
                          value === "inset" ||
                          value === "floating" ||
                          value === "sidebar"
                        ) {
                          onChange({ sidebar: value });
                        } else {
                          onChange({
                            layout:
                              value === "fullLayout" ? "offcanvas" : "icon",
                          });
                          setOpen(value === "default");
                        }
                      }}
                    />
                    <span className="relative mb-1 block rounded-md border group-data-[state=checked]:border-primary peer-focus-visible:ring-2">
                      <Icon className="w-full fill-primary stroke-primary group-data-[state=unchecked]:fill-muted-foreground group-data-[state=unchecked]:stroke-muted-foreground" />
                      {checked && (
                        <CircleCheck className="absolute -top-2 -right-2 size-5 fill-primary stroke-primary-foreground" />
                      )}
                    </span>
                    {t(value)}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <SheetFooter>
        <Button
          variant="outline"
          onClick={() => {
            onChange({ theme: "light", sidebar: "inset", layout: "icon" });
            setOpen(true);
          }}
        >
          {t("reset")}
        </Button>
      </SheetFooter>
    </DashboardSheet>
  );
}
