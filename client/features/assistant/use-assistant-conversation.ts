import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useSelection, type TourSelection } from "./selection";
import { preferencesApi, conversationApi, sendMessage } from "./assistant.api";
import { createReplyStream } from "./reply-stream";
import type { Conversation } from "./assistant.schema";
import { guestChat } from "./guest-chat";

export type HistoryAction = { id: string; action: "open" | "delete" };

type HistoryRequest =
  | { id: string; action: "open"; signal: AbortSignal }
  | { id: string; action: "delete" };

type ChatInput = {
  verification?: string;
  message: string;
  selection?: TourSelection;
};

export function useAssistantConversation(owner?: string) {
  const selection = useSelection();
  const client = useQueryClient();
  const [conversationId, setConversationId] = useState<string>();
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState<Conversation>({
    turns: [],
    summary: "",
  });
  const [draft, setDraft] = useState("");
  const pendingRead = useRef<AbortController | null>(null);
  const active = useRef<AbortController | null>(null);
  const [stream] = useState(createReplyStream);
  const locale = useLocale();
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
    mutationFn: async (request: HistoryRequest) => {
      if (request.action === "delete") {
        await conversationApi.remove(request.id);

        return undefined;
      }

      try {
        return await conversationApi.read(request.id, request.signal);
      } catch (error) {
        if (request.signal.aborted) {
          return undefined;
        }

        throw error;
      }
    },
    onSuccess: (data, request) => {
      const { id } = request;

      if (request.action === "open") {
        if (request.signal.aborted || !data) {
          return;
        }

        setConversationId(id);
        setConversation(data);
        setDraft("");
        send.reset();

        return;
      }

      if (id === conversationId) {
        reset();
      }

      void client.invalidateQueries({ queryKey });
    },
  });
  const send = useMutation({
    mutationFn: async ({
      message,
      verification,
      selection: selectedTour,
    }: ChatInput) => {
      const controller = new AbortController();
      active.current = controller;
      stream.reset();

      const result = await sendMessage(
        locale,
        message,
        conversation,
        selectedTour ?? selection?.current,
        owner ? { userId: owner, conversationId } : undefined,
        {
          signal: controller.signal,
          verification,
          onProgress: stream.push,
        },
      );
      controller.signal.throwIfAborted();
      active.current = null;
      await stream.finish(result.reply.text);

      return result;
    },
    onSettled: () => {
      const cancelled = active.current?.signal.aborted;
      active.current = null;
      stream.stop();

      if (cancelled) {
        send.reset();
      }
    },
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

  useEffect(
    () => () => {
      pendingRead.current?.abort();
      stream.stop();
      active.current?.abort();
    },
    [stream],
  );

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

  function onOpenChange(value: boolean) {
    if (value && !owner) {
      setConversation(guestChat.read(sessionStorage));
    }

    setOpen(value);
  }

  function changeHistory(
    { action, id }: HistoryAction,
    options?: { onSettled: () => void },
  ) {
    pendingRead.current?.abort();

    if (action === "delete") {
      change.mutate({ action, id }, options);

      return;
    }

    const controller = new AbortController();
    pendingRead.current = controller;
    change.mutate({ action, id, signal: controller.signal }, options);
  }

  function newChat() {
    pendingRead.current?.abort();
    change.reset();
    reset();
  }

  function stop() {
    stream.stop();
    active.current?.abort();
  }

  return {
    open,
    onOpenChange,
    newChat,
    stop,
    busy,
    welcome,
    conversationId,
    turns: conversation.turns,
    draft,
    setDraft,
    send,
    stream,
    changeHistory,
    loadedConversation: change.data,
    history: history.data,
    preferences: preferences.data,
    memory,
    hasError:
      change.isError ||
      history.isError ||
      preferences.isError ||
      memory.isError,
  };
}
