import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { TourLocale } from "../tours.schema";

export function TourLanguageSwitch({
  locale,
  disabled,
  hasError,
  onChange,
}: {
  locale: TourLocale;
  disabled: boolean;
  hasError?: (language: TourLocale) => boolean;
  onChange: (language: TourLocale) => void;
}) {
  const t = useTranslations("tourManagement");

  return (
    <div
      role="group"
      aria-label={t("contentLanguage")}
      className="flex gap-0.5 rounded-lg border p-0.5"
    >
      {(["vi", "en"] as const).map((language) => (
        <Button
          key={language}
          type="button"
          size="xs"
          variant={language === locale ? "default" : "ghost"}
          disabled={disabled}
          aria-pressed={language === locale}
          onClick={() => onChange(language)}
        >
          {language.toUpperCase()}
          {hasError?.(language) && " •"}
        </Button>
      ))}
    </div>
  );
}
