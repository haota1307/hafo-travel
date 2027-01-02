import Script from "next/script";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useEffectEvent } from "react";
import { ChatStatus } from "./chat-status";

type Turnstile = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: string;
      callback: (token: string) => void;
      "error-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
};

export function ChatVerification({
  siteKey,
  onSuccess,
}: {
  siteKey: string;
  onSuccess: (token: string) => void;
}) {
  const t = useTranslations("Assistant");
  const element = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const verify = useEffectEvent(onSuccess);

  useEffect(() => {
    const widget = (window as Window & { turnstile?: Turnstile }).turnstile;

    if (!ready || !element.current || !widget || failed) {
      return;
    }

    let active = true;
    const id = widget.render(element.current, {
      sitekey: siteKey,
      action: "chat",
      size: "compact",
      callback: (token) => {
        if (active) {
          active = false;
          verify(token);
        }
      },
      "error-callback": () => {
        if (active) {
          setFailed(true);
        }
      },
    });

    return () => {
      active = false;
      widget.remove(id);
    };
  }, [ready, failed, siteKey]);

  if (failed) {
    return <ChatStatus state="error" />;
  }

  return (
    <div className="space-y-2">
      <p role="status">{t("verify")}</p>
      <div ref={element} />
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
