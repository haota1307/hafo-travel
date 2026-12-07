import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export type RetreatNavigationEntry = { id: string; title: string };

export function RetreatNavigation({
  className,
  visible,
}: {
  className: string;
  visible: readonly RetreatNavigationEntry[];
}) {
  const t = useTranslations("publicSite");

  if (!visible.length) {
    return null;
  }

  return (
    <nav
      className={"retreat-page-info__nav " + className}
      aria-label={t("retreatNavigation")}
    >
      {visible.map(({ id, title }) => (
        <div className="retreat-page-info__link" key={id}>
          <Button
            variant="ghost"
            className="retreat-section-link"
            nativeButton={false}
            render={<a data-target={id} href={"#" + id} />}
          >
            {title}
          </Button>
        </div>
      ))}
    </nav>
  );
}
