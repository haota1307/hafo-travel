import type { TourSelection } from "./selection";
import { authApiRequest } from "@/features/auth/auth.api";
import http, { HttpError } from "@/lib/http";
import {
  AssistantResponseSchema,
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

export async function sendMessage(...args: Parameters<typeof messageRequest>) {
  const { path, body, owner } = messageRequest(...args);
  const send = () => http.post(path, body);
  const { payload } = await send().catch(async (error: unknown) => {
    if (!owner || !(error instanceof HttpError) || error.status !== 401) {
      throw error;
    }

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

  async read(id: string) {
    const { payload } = await http.getAuthenticated(path + "/" + id);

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
