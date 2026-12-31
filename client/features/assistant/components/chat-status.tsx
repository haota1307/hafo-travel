import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ChatProgress } from "../assistant.schema";
import { AssistantAvatar } from "./assistant-mascot";

export function ChatStatus({
  state,
  stage,
  status,
  onNavigate,
}: {
  state: "waiting" | "error";
  stage?: Extract<ChatProgress, { stage: string }>["stage"];
  status?: number;
  onNavigate?: () => void;
}) {
  const t = useTranslations("Assistant");

  if (state === "waiting") {
    return (
      <div
        role="status"
        className="flex items-center gap-2 text-muted-foreground"
      >
        <AssistantAvatar />
        <span className="motion-safe:animate-pulse">
          {stage ? t(`stage.${stage}`) : t(state)}
        </span>
      </div>
    );
  }

  if (status === 401) {
    return <p role="alert">{t("session")}</p>;
  }

  return (
    <div role="alert">
      {t(status === 429 ? "limit" : "error")}{" "}
      <Link href="/contacts" className="underline" onClick={onNavigate}>
        {t("contact")}
      </Link>
    </div>
  );
}
