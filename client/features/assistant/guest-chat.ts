import { ConversationSchema, type Conversation } from "./assistant.schema";

const key = "assistant.chat";

export function showAssistant(path: string) {
  return !/^\/account(?:\/|$)|\/(?:book|payments?)(?:\/|$)/.test(path);
}

export const guestChat = {
  read(storage: Pick<Storage, "getItem">): Conversation {
    try {
      const parsed = ConversationSchema.safeParse(
        JSON.parse(storage.getItem(key) ?? "null"),
      );

      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      return { turns: [], summary: "" };
    }

    return { turns: [], summary: "" };
  },

  save(
    storage: Pick<Storage, "setItem" | "removeItem">,
    conversation: Conversation,
  ) {
    try {
      if (!conversation.turns.length) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, JSON.stringify(conversation));
      }
    } catch {
      return;
    }
  },
};
