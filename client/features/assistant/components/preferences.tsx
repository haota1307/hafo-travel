import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Preference } from "../assistant.schema";

export function PreferenceAction({
  preference,
  saved,
  confirm,
  disabled,
}: {
  preference: Preference;
  saved: Preference[];
  confirm: (id: string) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("Assistant");

  if (saved.some((item) => item.text === preference.text)) {
    return null;
  }

  return (
    <div className="grid gap-2 rounded-xl border p-3">
      <p>{preference.text}</p>
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => confirm(preference.id)}
      >
        {t("save")}
      </Button>
    </div>
  );
}

export function Preferences({
  saved,
  forget,
  disabled,
}: {
  saved: Preference[];
  forget: (id: string) => void;
  disabled: boolean;
}) {
  const t = useTranslations("Assistant");

  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">
        {t("preferences")}
      </summary>
      <div className="max-h-36 overflow-auto text-sm">
        {!saved.length && <p>{t("noPreferences")}</p>}
        {saved.map((item) => (
          <div
            className="flex items-center justify-between gap-2"
            key={item.id}
          >
            <p>{item.text}</p>
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => forget(item.id)}
            >
              {t("forget")}
            </Button>
          </div>
        ))}
      </div>
    </details>
  );
}
