import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export const retreatNavigation = [
  { id: "about", label: "aboutRetreats" },
  { id: "full-program", label: "fullProgram" },
  { id: "food", label: "food" },
  { id: "team", label: "team" },
  { id: "location", label: "location" },
] as const;

export function RetreatNavigation({
  className,
  visible,
}: {
  className: string;
  visible: readonly string[];
}) {
  const t = useTranslations("publicSite");
  const sections = retreatNavigation.filter(({ id }) => visible.includes(id));

  if (!sections.length) {
    return null;
  }

  return (
    <nav
      className={"retreat-page-info__nav " + className}
      aria-label={t("retreatNavigation")}
    >
      {sections.map(({ id, label }) => (
        <div className="retreat-page-info__link" key={id}>
          <Button
            variant="ghost"
            className="retreat-section-link"
            nativeButton={false}
            render={<a data-target={id} href={"#" + id} />}
          >
            {t(label)}
          </Button>
        </div>
      ))}
    </nav>
  );
}
