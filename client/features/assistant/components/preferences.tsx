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
