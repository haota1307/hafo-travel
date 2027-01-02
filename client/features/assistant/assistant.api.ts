import type { TourSelection } from "./selection";
import { authApiRequest } from "@/features/auth/auth.api";
import http, { HttpError } from "@/lib/http";
import {
  AssistantResponseSchema,
  ProgressSchema,
  type ChatProgress,
  PreferencesSchema,
  HistorySchema,
  ConversationSchema,
  type Conversation,
} from "./assistant.schema";

type Account = { userId: string; conversationId?: string };

export function messageRequest(
  locale: string,
  message: string,
  conversation: Conversation,
  selection?: TourSelection,
  account?: Account,
) {
  if (account) {
    return {
      owner: account.userId,
      path: "/account/assistant/messages",
      body: {
        locale,
        message,
        selection,
        conversationId: account.conversationId,
      },
    };
  }

  const history = conversation.turns.slice(-4).flatMap((turn) => [
    { role: "user", text: turn.message },
    { role: "assistant", text: turn.reply.text.slice(0, 1800) },
  ]);

  return {
    path: "/public/assistant/messages",
    body: {
      locale,
      message,
      selection,
      history,
      summary: conversation.summary,
    },
  };
}

type StreamOptions = {
  verification?: string;
  signal: AbortSignal;
  onProgress: (event: ChatProgress) => void;
};

async function readReply(
  response: Response,
  { signal, onProgress }: StreamOptions,
) {
  if (
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  ) {
    throw new Error("Missing chat stream");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();

      if (done) {
        throw new Error("Incomplete chat stream");
      }

      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data:")) {
          continue;
        }

        const event = JSON.parse(line.slice(5));

        if (event.result) {
          return AssistantResponseSchema.parse(event.result);
        }

        onProgress(ProgressSchema.parse(event));
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function sendMessage(
  locale: string,
  message: string,
  conversation: Conversation,
  selection?: TourSelection,
  account?: Account,
  stream?: StreamOptions,
) {
  const { path, body, owner } = messageRequest(
    locale,
    message,
    conversation,
    selection,
    account,
  );
  const send = () =>
    stream
      ? http.post(
          path,
          body,
          {
            headers: {
              Accept: "text/event-stream",
              ...(stream.verification
                ? { "x-turnstile-token": stream.verification }
                : {}),
            },
            signal: stream.signal,
          },
          (response) => readReply(response, stream),
        )
      : http.post(path, body);
  const { payload } = await send().catch(async (error: unknown) => {
    if (!owner || !(error instanceof HttpError) || error.status !== 401) {
      throw error;
    }

    stream?.signal.throwIfAborted();
    const session = await authApiRequest.session();

    if (session?.user.userId !== owner) {
      throw error;
    }

    return send();
  });

  return AssistantResponseSchema.parse(payload);
}

const path = "/account/assistant/conversations";

export const conversationApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path, { signal });

    return HistorySchema.parse(payload).items;
  },

  async read(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path + "/" + id, {
      signal,
    });

    return ConversationSchema.parse(payload);
  },

  remove(id: string) {
    return http.delete(path + "/" + id);
  },
};

const preferencesPath = "/account/assistant/preferences";

export const preferencesApi = {
  async list(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(preferencesPath, {
      signal,
    });

    return PreferencesSchema.parse(payload).items;
  },

  change({ id, forget }: { id: string; forget: boolean }) {
    const endpoint = preferencesPath + "/" + id;

    return forget ? http.delete(endpoint) : http.put(endpoint);
  },
};
