import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';

import type {
  AssistantRequest,
  AssistantResponse,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { ConversationRepository } from '@ai-agent/conversation/repositories/conversation.repository';
import { preferenceFilter } from '@ai-agent/conversation/domain/preference-intent';

const recentTurnLimit = 4;
const preferenceLimit = 4;

@Injectable()
export class ConversationService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;

  constructor(private readonly conversations: ConversationRepository) {}

  onModuleInit() {
    const purge = () =>
      this.conversations
        .purge()
        .catch(() => Logger.warn('Conversation cleanup failed'));
    this.timer = setInterval(purge, 3600000);

    return purge();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async prepare(request: AssistantRequest): Promise<AssistantRequest> {
    const { userId, conversationId } = request;

    if (!userId) {
      return request;
    }
    if (!conversationId) {
      return { ...request, history: [], summary: '' };
    }

    const { turns, summary } = await this.conversations.read(
      { userId, id: conversationId },
      recentTurnLimit,
    );
    const history = turns.flatMap((turn) => [
      { role: 'user', text: turn.message },
      { role: 'assistant', text: turn.reply?.text.slice(0, 1800) ?? '' },
    ]);

    return { ...request, history, summary };
  }

  async save(request: AssistantRequest, response: AssistantResponse) {
    if (!request.userId || !response.reply) {
      return response;
    }

    const conversationId = await this.conversations.append(
      request.userId,
      request.conversationId,
      { message: request.message, reply: response.reply },
      response.summary ?? '',
    );

    return { reply: response.reply, conversationId };
  }

  async relevant({ userId, message }: AssistantRequest) {
    if (!userId) {
      return [];
    }

    const matches = preferenceFilter(message);

    if (!matches) {
      return [];
    }

    const preferences = await this.conversations.preferences(userId);

    return preferences
      .map((item) => item.text)
      .filter(matches)
      .slice(0, preferenceLimit);
  }
}
