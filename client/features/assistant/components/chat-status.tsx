import { useNow, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ChatProgress } from "../assistant.schema";
import { AssistantAvatar } from "./assistant-mascot";

function RetryNotice({ retryAt }: { retryAt: number }) {
  const t = useTranslations("Assistant");
  const now = useNow({ updateInterval: 1000 });
  const seconds = Math.ceil((retryAt - now.getTime()) / 1000);

  return (
    <span>{seconds > 0 ? t("retryIn", { seconds }) : t("retryReady")}</span>
  );
}

export function ChatStatus({
  state,
  stage,
  status,
  guest,
  retryAt,
  onNavigate,
}: {
  state: "waiting" | "error";
  stage?: Extract<ChatProgress, { stage: string }>["stage"];
  status?: number;
  guest?: boolean;
  retryAt?: number;
  onNavigate?: () => void;
}) {
  const t = useTranslations("Assistant");

  if (state === "waiting") {
    return (
      <div
        role="status"
        className="flex items-start gap-2 text-muted-foreground"
      >
        <AssistantAvatar />
        <span className="motion-safe:animate-pulse">
          {stage ? t(`stage.${stage}`) : t(state)}
        </span>
      </div>
    );
  }

  if (status === 429) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <AssistantAvatar />
        <div className="space-y-2">
          {retryAt ? (
            <RetryNotice retryAt={retryAt} />
          ) : (
            <span>{t("limit")}</span>
          )}
          {guest && (
            <p>
              {t.rich("signInHint", {
                login: (label) => (
                  <Link
                    href="/auth/login"
                    className="font-medium text-primary underline underline-offset-2"
                    onClick={onNavigate}
                  >
                    {label}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (status === 401) {
    return <p role="alert">{t("session")}</p>;
  }

  return (
    <div role="alert">
      {t("error")}{" "}
      <Link href="/contacts" className="underline" onClick={onNavigate}>
        {t("contact")}
      </Link>
    </div>
  );
}
