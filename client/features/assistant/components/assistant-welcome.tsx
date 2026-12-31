import { Compass } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { AssistantMascot } from "./assistant-mascot";

const questions = ["weekend", "beach", "family", "budget"] as const;

export function AssistantWelcome({
  name,
  disabled,
  onAsk,
  onNavigate,
}: {
  name?: string;
  disabled: boolean;
  onAsk: (question: string) => void;
  onNavigate: () => void;
}) {
  const t = useTranslations("Assistant");

  return (
    <div className="@container mx-auto flex min-h-full max-w-2xl flex-col gap-4 px-4 pt-2 pb-1">
      <div className="my-auto flex flex-col items-center gap-3 text-center">
        <AssistantMascot size={72} />
        <h3 className="text-xl leading-snug font-medium text-balance wrap-anywhere">
          {name
            ? t.rich("greeting", {
                name,
                strong: (text) => (
                  <strong className="text-primary">{text}</strong>
                ),
              })
            : t("intro")}
        </h3>
        <div className="flex w-full max-w-xl flex-col items-center justify-center gap-2 @lg:flex-row @lg:flex-wrap">
          {questions.map((key) => {
            const question = t(`questions.${key}`);

            return (
              <Button
                key={key}
                variant="outline"
                disabled={disabled}
                onClick={() => onAsk(question)}
                className="h-auto min-h-8 max-w-full rounded-full bg-transparent px-3 py-1.5 font-normal whitespace-normal text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
              >
                {question}
              </Button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-primary/25 p-3 sm:mx-3">
        <span className="hidden size-9 shrink-0 place-items-center rounded-lg border border-primary/20 text-primary min-[380px]:grid">
          <Compass className="size-5" />
        </span>
        <div className="flex-1">
          <p className="font-semibold">{t("discover")}</p>
          <p className="text-xs leading-5 text-muted-foreground">
            {t("discoverHint")}
          </p>
        </div>
        <Link
          href="/experiences"
          onClick={onNavigate}
          className={buttonVariants()}
        >
          {t("browse")}
        </Link>
      </div>
    </div>
  );
}
