"use client";

import {
  lazy,
  Suspense,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { ArrowUp, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AssistantWelcome } from "./assistant-welcome";
import { ChatHistory, ChatPanel } from "./chat-panel";
import { usePathname } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { ChatVerification } from "./chat-verification";
import { ChatStatus } from "./chat-status";
import { useGetSession } from "@/features/auth/auth.queries";
import { PreferenceAction } from "./preferences";
import { AssistantAvatar } from "./assistant-mascot";
import { followChat } from "../chat-scroll";
import type { createReplyStream } from "../reply-stream";
import { showAssistant } from "../guest-chat";
import { useAssistantConversation } from "../use-assistant-conversation";

const AssistantMessage = lazy(async () => {
  const { AssistantMessage } = await import("./assistant-message");

  return { default: AssistantMessage };
});

export function AssistantChat() {
  const path = usePathname();
  const session = useGetSession();
  const owner = session.data?.user.userId;

  if (!showAssistant(path) || session.isPending) {
    return null;
  }

  return (
    <ChatWindow
      key={owner ?? "guest"}
      owner={owner}
      name={session.data?.user.fullName.trim()}
    />
  );
}

function ChatWindow({ owner, name }: { owner?: string; name?: string }) {
  const t = useTranslations("Assistant");
  const [log, setLog] = useState<HTMLDivElement | null>(null);
  const {
    open,
    onOpenChange,
    newChat,
    stop,
    busy,
    welcome,
    conversationId,
    turns,
    draft,
    setDraft,
    send,
    stream,
    loadedConversation,
    changeHistory,
    history,
    preferences,
    memory,
    hasError,
  } = useAssistantConversation(owner);

  useLayoutEffect(() => {
    if (open && log && !welcome) {
      return followChat(log);
    }
  }, [log, open, welcome, send.submittedAt, loadedConversation]);

  return (
    <ChatPanel
      open={open}
      onOpenChange={onOpenChange}
      busy={busy}
      onNewChat={newChat}
      history={
        owner && (
          <ChatHistory
            items={history}
            active={conversationId}
            busy={busy}
            onChange={changeHistory}
          />
        )
      }
    >
      {hasError && (
        <p className="px-4 py-2 text-center text-destructive" role="alert">
          {t("error")}
        </p>
      )}
      <div
        ref={setLog}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
      >
        {welcome ? (
          <AssistantWelcome
            name={name}
            disabled={busy}
            onAsk={(message) => send.mutate({ message })}
            onNavigate={() => onOpenChange(false)}
          />
        ) : (
          <div
            role="log"
            aria-live="polite"
            className="mx-auto max-w-2xl space-y-6 px-4 py-5 leading-relaxed wrap-anywhere"
          >
            {turns.map(({ message, reply }, index) => (
              <div key={index} className="space-y-3">
                <UserMessage message={message} />
                <Suspense fallback={<ReplyPreview text={reply.text} />}>
                  <AssistantMessage
                    reply={reply}
                    onFollowUp={
                      !busy && index === turns.length - 1
                        ? (message) => send.mutate({ message })
                        : undefined
                    }
                    onConsult={
                      busy
                        ? undefined
                        : (message, selection) =>
                            send.mutate({ message, selection })
                    }
                    onNavigate={() => onOpenChange(false)}
                  >
                    {owner && reply.preference && preferences && (
                      <PreferenceAction
                        preference={reply.preference}
                        saved={preferences}
                        disabled={memory.isPending}
                        confirm={(id) => memory.mutate({ id, forget: false })}
                      />
                    )}
                  </AssistantMessage>
                </Suspense>
              </div>
            ))}

            {(send.isPending || send.isError) && (
              <UserMessage message={send.variables.message} />
            )}
            {send.isPending && <StreamingReply stream={stream} />}
            {send.isError &&
              (send.error instanceof HttpError &&
              send.error.status === 428 &&
              process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
                <ChatVerification
                  key={send.failureCount + "-" + send.submittedAt}
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                  onSuccess={(verification) =>
                    send.mutate({ ...send.variables, verification })
                  }
                />
              ) : (
                <ChatStatus
                  state="error"
                  guest={!owner}
                  retryAt={
                    send.error instanceof HttpError
                      ? send.error.retryAt
                      : undefined
                  }
                  status={
                    send.error instanceof HttpError
                      ? send.error.status
                      : undefined
                  }
                  onNavigate={() => onOpenChange(false)}
                />
              ))}
          </div>
        )}
      </div>
      <form
        className="mx-auto w-full max-w-2xl shrink-0 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();

          if (draft.trim() && !busy) {
            send.mutate({ message: draft.trim() });
          }
        }}
      >
        <div className="relative">
          <Textarea
            value={send.isPending ? "" : draft}
            readOnly={busy}
            rows={1}
            maxLength={1200}
            className="max-h-28 min-h-0 resize-none rounded-2xl border-border bg-muted/60 py-2 pr-12 pl-4 leading-6 placeholder:truncate focus-visible:ring-2"
            placeholder={t("prompt")}
            aria-label={t("prompt")}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {send.isPending ? (
            <Button
              type="button"
              size="icon"
              className="absolute right-1.25 bottom-1.25 size-8 rounded-full"
              aria-label={t("stop")}
              onClick={stop}
            >
              <Square className="size-3 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className="absolute right-1.25 bottom-1.25 size-8 rounded-full"
              aria-label={t("send")}
              disabled={!draft.trim() || busy}
            >
              <ArrowUp />
            </Button>
          )}
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {t("disclaimer")}
        </p>
      </form>
    </ChatPanel>
  );
}

function StreamingReply({
  stream,
}: {
  stream: ReturnType<typeof createReplyStream>;
}) {
  const { text, stage } = useSyncExternalStore(
    stream.subscribe,
    stream.snapshot,
    stream.snapshot,
  );

  return text ? (
    <ReplyPreview text={text} />
  ) : (
    <ChatStatus state="waiting" stage={stage} />
  );
}

function ReplyPreview({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2" aria-busy="true">
      <AssistantAvatar />
      <p className="min-w-0 flex-1 pt-1.5 whitespace-pre-wrap">{text}</p>
    </div>
  );
}

function UserMessage({ message }: { message: string }) {
  return (
    <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 whitespace-pre-wrap text-primary-foreground">
      {message}
    </p>
  );
}
