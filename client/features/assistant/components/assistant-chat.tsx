"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AssistantWelcome } from "./assistant-welcome";
import { ChatHistory, ChatPanel } from "./chat-panel";
import { usePathname } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { useSelection, type TourSelection } from "../selection";
import { ChatStatus } from "./chat-status";
import { useGetSession } from "@/features/auth/auth.queries";
import { PreferenceAction, Preferences } from "./preferences";
import { preferencesApi, conversationApi, sendMessage } from "../assistant.api";
import type { Conversation } from "../assistant.schema";
import { guestChat, showAssistant } from "../guest-chat";

type ChatInput = {
  message: string;
  selection?: TourSelection;
};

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
  const selection = useSelection();
  const client = useQueryClient();
  const [conversationId, setConversationId] = useState<string>();
  const t = useTranslations("Assistant");
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState<Conversation>({
    turns: [],
    summary: "",
  });
  const [draft, setDraft] = useState("");
  const locale = useLocale();
  const [log, setLog] = useState<HTMLDivElement | null>(null);
  const preferencesKey = ["assistant", owner, "preferences"];
  const preferences = useQuery({
    queryKey: preferencesKey,
    gcTime: 0,
    enabled: open && !!owner,
    queryFn: ({ signal }) => preferencesApi.list(signal),
  });
  const memory = useMutation({
    mutationFn: preferencesApi.change,
    onSuccess: () => client.invalidateQueries({ queryKey: preferencesKey }),
  });
  const queryKey = ["assistant", owner, "conversations"];
  const history = useQuery({
    queryKey,
    gcTime: 0,
    enabled: open && !!owner,
    queryFn: ({ signal }) => conversationApi.list(signal),
  });
  const change = useMutation({
    mutationFn: async ({ id, remove }: { id: string; remove: boolean }) => {
      if (remove) {
        await conversationApi.remove(id);

        return undefined;
      }

      return conversationApi.read(id);
    },
    onSuccess: (data, { id }) => {
      if (data) {
        setConversationId(id);
        setConversation(data);
        setDraft("");
        send.reset();
      } else {
        if (id === conversationId) {
          reset();
        }

        void client.invalidateQueries({ queryKey });
      }
    },
  });
  const send = useMutation({
    mutationFn: ({ message, selection: selectedTour }: ChatInput) =>
      sendMessage(
        locale,
        message,
        conversation,
        selectedTour ?? selection?.current,
        owner ? { userId: owner, conversationId } : undefined,
      ),
    onSuccess: (response, { message }) => {
      const next = {
        turns: [...conversation.turns, { message, reply: response.reply }],
        summary: response.summary ?? "",
      };
      setConversation(next);

      if (owner) {
        setConversationId(response.conversationId);
        void client.invalidateQueries({ queryKey });
      } else {
        guestChat.save(sessionStorage, next);
      }

      if (message === draft.trim()) {
        setDraft("");
      }
    },
  });

  const welcome =
    !conversation.turns.length && !send.isPending && !send.isError;

  useEffect(() => {
    if (open && log && !welcome) {
      log.scrollTo({ top: log.scrollHeight });
    }
  }, [conversation, log, open, send.status, welcome]);

  const busy = send.isPending || change.isPending;

  function reset() {
    const next = { turns: [], summary: "" };
    setConversationId(undefined);
    setConversation(next);
    setDraft("");
    send.reset();

    if (!owner) {
      guestChat.save(sessionStorage, next);
    }
  }

  return (
    <ChatPanel
      open={open}
      onOpenChange={(value) => {
        if (value && !owner) {
          setConversation(guestChat.read(sessionStorage));
        }

        setOpen(value);
      }}
      busy={busy}
      onNewChat={() => {
        change.reset();
        reset();
      }}
      history={
        owner && (
          <ChatHistory
            items={history.data}
            active={conversationId}
            busy={busy}
            onChange={change.mutate}
          >
            {preferences.data && (
              <Preferences
                saved={preferences.data}
                forget={(id) => memory.mutate({ id, forget: true })}
                disabled={memory.isPending}
              />
            )}
          </ChatHistory>
        )
      }
    >
      {(change.isError ||
        history.isError ||
        preferences.isError ||
        memory.isError) && (
        <p className="px-4 py-2 text-center text-destructive" role="alert">
          {t("error")}
        </p>
      )}
      <Suspense
        fallback={
          <div className="flex-1 p-4">
            <ChatStatus state="waiting" />
          </div>
        }
      >
        <div
          ref={setLog}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {welcome ? (
            <AssistantWelcome
              name={name}
              disabled={busy}
              onAsk={(message) => send.mutate({ message })}
              onNavigate={() => setOpen(false)}
            />
          ) : (
            <div
              role="log"
              aria-live="polite"
              className="mx-auto max-w-2xl space-y-6 px-4 py-5 leading-relaxed wrap-anywhere"
            >
              {conversation.turns.map(({ message, reply }, index) => (
                <div key={index} className="space-y-3">
                  <UserMessage message={message} />
                  <AssistantMessage
                    reply={reply}
                    onConsult={
                      busy
                        ? undefined
                        : (message, selection) =>
                            send.mutate({ message, selection })
                    }
                    onNavigate={() => setOpen(false)}
                  >
                    {owner && reply.preference && preferences.data && (
                      <PreferenceAction
                        preference={reply.preference}
                        saved={preferences.data}
                        disabled={memory.isPending}
                        confirm={(id) => memory.mutate({ id, forget: false })}
                      />
                    )}
                  </AssistantMessage>
                </div>
              ))}

              {(send.isPending || send.isError) && (
                <UserMessage message={send.variables.message} />
              )}
              {send.isPending && <ChatStatus state="waiting" />}
              {send.isError && (
                <ChatStatus
                  state="error"
                  status={
                    send.error instanceof HttpError
                      ? send.error.status
                      : undefined
                  }
                  onNavigate={() => setOpen(false)}
                />
              )}
            </div>
          )}
        </div>
      </Suspense>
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
          <Button
            type="submit"
            size="icon"
            className="absolute right-1.25 bottom-1.25 size-8 rounded-full"
            aria-label={t("send")}
            disabled={!draft.trim() || busy}
          >
            <ArrowUp />
          </Button>
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {t("disclaimer")}
        </p>
      </form>
    </ChatPanel>
  );
}

function UserMessage({ message }: { message: string }) {
  return (
    <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 whitespace-pre-wrap text-primary-foreground">
      {message}
    </p>
  );
}
