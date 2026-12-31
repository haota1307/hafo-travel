import { Injectable } from '@nestjs/common';

import type {
  AssistantRequest,
  AssistantResponse,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { AgentConfiguration } from '@ai-agent/config/agent.configuration';
import { ConversationService } from '@ai-agent/conversation/services/conversation.service';
import {
  ToolsService,
  type Turn,
} from '@ai-agent/tools/services/tools.service';
import { tools } from '@ai-agent/tools/tool-definitions';
import { buildInput, instructions, summarize } from '@ai-agent/agent/context';
import {
  OpenAiService,
  TokenLimit,
} from '@ai-agent/agent/services/open-ai.service';
import { safeJson } from '@ai-agent/agent/domain/contact-redaction';

@Injectable()
export class AgentService {
  constructor(
    private readonly config: AgentConfiguration,
    private readonly conversations: ConversationService,
    private readonly provider: OpenAiService,
    private readonly lookup: ToolsService,
  ) {}

  async send(input: AssistantRequest, context: GrpcCallContext) {
    const request = await this.conversations.prepare(input);
    const response = await this.respond(request, context);

    if (response.reply) {
      response.summary = summarize(request, response.reply);
    }

    return this.conversations.save(request, response);
  }

  private async respond(
    request: AssistantRequest,
    context: GrpcCallContext,
  ): Promise<AssistantResponse> {
    const vi = request.locale === 'vi';
    const budget = {
      remaining: this.config.MAX_TOKENS,
      context,
    };
    const turn: Turn = {
      request,
      budget,
      excerpts: 0,
      reply: { text: '', tours: [], sources: [], quotes: [] },
    };
    const preferences = await this.conversations.relevant(request);
    const allowed = request.userId
      ? tools
      : tools.filter((tool) => tool.name !== 'suggest_preference');
    const input: object[] = buildInput(request, preferences);

    try {
      const limit = this.config.MAX_TOOL_CALLS;

      for (let count = 0; count <= limit; count++) {
        const output = await this.provider.respond(
          input,
          instructions(request.locale),
          allowed,
          budget,
        );
        const call = output.find((item) => item.type === 'function_call');

        if (!call) {
          const message = output.find((item) => item.type === 'message');
          const text = message?.content.find(
            (item) => item.type === 'output_text',
          )?.text;

          if (!text) {
            break;
          }

          return {
            reply: {
              ...turn.reply,
              text,
              contact: turn.reply.contact || count === 0,
            },
          };
        }
        if (count === limit) {
          throw new TokenLimit();
        }

        const value = await this.lookup.run(call.name, call.arguments, turn);
        input.push(
          {
            type: call.type,
            name: call.name,
            call_id: call.call_id,
            arguments: safeJson(JSON.parse(call.arguments)),
          },
          {
            type: 'function_call_output',
            call_id: call.call_id,
            output: safeJson(value),
          },
        );
      }
    } catch (error) {
      if (error instanceof TokenLimit) {
        return {
          reply: {
            text: vi
              ? 'Đã đạt giới hạn lượt này. Vui lòng rút ngắn câu hỏi.'
              : 'Turn limit reached. Please shorten your question.',
            contact: true,
            tours: [],
            sources: [],
            quotes: [],
          },
        };
      }
    }

    return {
      reply: {
        text: vi
          ? 'Chưa thể xác minh kết quả. Hãy thử lại hoặc liên hệ với chúng tôi.'
          : 'Unable to verify results. Please retry or contact us.',
        contact: true,
        tours: [],
        sources: [],
        quotes: [],
      },
    };
  }
}
