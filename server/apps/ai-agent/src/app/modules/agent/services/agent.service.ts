import { TurnMetrics } from '@ai-agent/agent/domain/turn-metrics';
import { Injectable, Logger } from '@nestjs/common';

import type {
  AssistantEvent,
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
import {
  tools,
  InvalidArguments,
  parseArguments,
} from '@ai-agent/tools/tool-definitions';
import {
  tripState,
  summarize,
  type TripState,
} from '@ai-agent/agent/domain/trip-state';
import {
  buildInput,
  instructions,
  isUnrelatedTask,
} from '@ai-agent/agent/context';
import {
  OpenAiService,
  TokenLimit,
} from '@ai-agent/agent/services/open-ai.service';
import { safeJson } from '@ai-agent/agent/domain/contact-redaction';

function verifiedText(text: string, { reply, request }: Turn) {
  const [quote] = reply.quotes;

  if (reply.quotes.length !== 1 || quote.totalVnd == null) {
    return text;
  }

  const vi = request.locale === 'vi';
  const total = quote.totalVnd.toLocaleString(vi ? 'vi-VN' : 'en-US');
  const seats = quote.remainingSeats;
  const plain = text.replaceAll('*', '');
  const amounts = [
    ...plain.matchAll(
      /(?:VND\s*([\d.,]+)|(\d[\d.,]*)\s*(?:đồng|đ|₫|VND|VNĐ))/giu,
    ),
  ];
  const counts = [...plain.matchAll(/(\d+)\s*(?:chỗ|seats?)/giu)];

  const cart = /giỏ|giữ chỗ|\bcart\b|\bhold\b/iu.test(request.message);

  if (
    !cart &&
    amounts.length === 1 &&
    amounts[0].slice(1).join('').replace(/[.,]$/u, '') === total &&
    (seats == null
      ? !counts.length
      : counts.length === 1 && Number(counts[0][1]) === seats)
  ) {
    return text;
  }

  const price = vi
    ? `Tổng giá dự kiến là ${total} đồng.`
    : `Estimated total: VND ${total}.`;

  const availability =
    seats == null
      ? ''
      : vi
        ? ` Còn ${seats} chỗ.`
        : ` Seats remaining: ${seats}.`;
  const confirmation = !cart
    ? ''
    : vi
      ? ' Bạn cần bấm “Thêm vào giỏ” để lưu lựa chọn. Thêm vào giỏ chưa giữ chỗ.'
      : ' Click “Add to cart” to save your choice. This does not reserve seats.';

  return price + availability + confirmation;
}

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);

  constructor(
    private readonly config: AgentConfiguration,
    private readonly conversations: ConversationService,
    private readonly provider: OpenAiService,
    private readonly lookup: ToolsService,
  ) {}

  async send(
    input: AssistantRequest,
    context: GrpcCallContext,
    emit?: (event: AssistantEvent) => void,
  ) {
    const metrics = new TurnMetrics();
    const deadline = Math.min(
      Number(context.deadline ?? Infinity),
      metrics.started + this.config.TURN_TIMEOUT_MS,
    );
    const timeout = AbortSignal.timeout(Math.max(0, deadline - Date.now()));
    const signal = context.signal
      ? AbortSignal.any([timeout, context.signal])
      : timeout;
    const budget = {
      emit,
      remaining: this.config.MAX_TOKENS,
      metrics,
      context: {
        ...context,
        deadline,
        signal,
        maxRetries: 1 as const,
        onAttempt: () => {
          metrics.grpcCalls++;
        },
      },
    };

    try {
      context.signal?.throwIfAborted();
      const request = await this.conversations.prepare(input);

      if (isUnrelatedTask(request.message)) {
        metrics.outcome = 'off-topic';
        const text =
          request.locale === 'vi'
            ? 'Sen chỉ hỗ trợ tư vấn du lịch thôi nhé. Bạn đang muốn đi đâu để Sen gợi ý hành trình phù hợp?'
            : 'I can help with travel plans and tours. Where would you like to go?';

        return await this.conversations.save(request, {
          summary: request.summary,
          reply: { text, tours: [], quotes: [], sources: [] },
        });
      }

      const state = tripState(request.summary);
      const response = await this.respond(request, budget, state);

      if (response.reply) {
        response.summary = summarize(state, request.message, response.reply);
      }

      context.signal?.throwIfAborted();

      return await this.conversations.save(request, response);
    } catch (error) {
      metrics.outcome = context.signal?.aborted ? 'cancelled' : 'error';
      throw error;
    } finally {
      this.logger.log({
        event: 'assistant.turn',
        requestId: context.processId,
        ...metrics,
        durationMs: Date.now() - metrics.started,
        cacheHitRate: metrics.cacheReads
          ? metrics.cacheHits / metrics.cacheReads
          : null,
      });
    }
  }

  private async respond(
    request: AssistantRequest,
    budget: Turn['budget'] & { metrics: TurnMetrics },
    state: TripState,
  ): Promise<AssistantResponse> {
    const vi = request.locale === 'vi';
    const { metrics } = budget;
    const turn: Turn = {
      request,
      budget,
      excerpts: 0,
      state,
      reply: { text: '', tours: [], sources: [], quotes: [] },
    };
    const preferences = await this.conversations.relevant(request);
    const allowed = tools.filter(
      (tool) =>
        (request.userId || tool.name !== 'suggest_preference') &&
        (state.choices.length >= 2 || tool.name !== 'compare_tours'),
    );
    const input: object[] = buildInput(request, preferences, state);

    let countLimitReached = false;

    try {
      let corrected = false;
      let available = allowed;
      const results = new Map<string, unknown>();
      const limit = this.config.MAX_TOOL_CALLS;

      for (let count = 0; count <= limit; count++) {
        const output = await this.provider.respond(
          input,
          instructions(request.locale),
          available,
          budget,
        );
        const call = output.find((item) => item.type === 'function_call');

        if (!call) {
          const message = output.find((item) => item.type === 'message');
          const text = message?.content
            .find((item) => item.type === 'output_text')
            ?.text?.replace(/\uE200cite\uE202[^\uE201]*\uE201/gu, '')
            .trim();

          if (!text) {
            break;
          }

          return {
            reply: {
              ...turn.reply,
              text: verifiedText(text, turn),
              contact: turn.reply.contact || count === 0,
            },
          };
        }
        if (count === limit) {
          countLimitReached = true;
          throw new TokenLimit();
        }

        const started = Date.now();
        let args: Record<string, unknown> = {};
        let value: unknown;
        let cached = false;

        try {
          if (!available.some((tool) => tool.name === call.name)) {
            throw new Error('Unsupported tool');
          }

          args = parseArguments(call.name, call.arguments);
          const fields = Object.entries(args)
            .filter(([key]) => key !== 'finalLookup')
            .sort(([a], [b]) => a.localeCompare(b));
          const cacheable =
            call.name !== 'suggest_preference' && !args.clarifyOnly;
          const key = () =>
            JSON.stringify([call.name, fields, state.needs, state.choices]);

          if (cacheable) {
            metrics.cacheReads++;
            value = results.get(key());
            cached = value !== undefined;
          }

          if (cached) {
            metrics.cacheHits++;
          } else {
            if (!args.clarifyOnly) {
              budget.emit?.({ stage: call.name });
            }

            value = await this.lookup.run(call.name, { ...args }, turn);

            if (turn.reply.text) {
              return { reply: turn.reply };
            }

            if (turn.reply.quotes.length) {
              budget.emit = undefined;
            }

            if (cacheable) {
              results.set(key(), value);
            }
          }
          if (
            args.finalLookup === true &&
            !(value && typeof value === 'object' && 'issue' in value)
          ) {
            available = [];
          }
        } catch (error) {
          metrics.errors++;

          if (!(error instanceof InvalidArguments) || corrected) {
            throw error;
          }

          corrected = true;
          value = {
            issue:
              'Invalid arguments. Correct once or ask for the missing detail.',
          };
        } finally {
          metrics.toolCalls++;
          metrics.tools.push({
            name:
              allowed.find((tool) => tool.name === call.name)?.name ??
              'unknown',
            durationMs: Date.now() - started,
            cached,
          });
        }

        input.push(
          {
            type: call.type,
            name: call.name,
            call_id: call.call_id,
            arguments: safeJson(args),
          },
          {
            type: 'function_call_output',
            call_id: call.call_id,
            output: safeJson(value),
          },
        );
      }
    } catch (error) {
      if (budget.context.signal?.aborted) {
        metrics.outcome = 'timeout';

        return {
          reply: {
            ...turn.reply,
            contact: true,
            text: vi
              ? 'Đã hết thời gian xử lý. Vui lòng thử lại.'
              : 'Time limit reached. Please retry.',
          },
        };
      }
      if (error instanceof TokenLimit) {
        metrics.outcome = countLimitReached ? 'tool-limit' : 'token-limit';

        return {
          reply: {
            ...turn.reply,
            text: vi
              ? 'Đã đạt giới hạn lượt này. Vui lòng rút ngắn câu hỏi.'
              : 'Turn limit reached. Please shorten your question.',
            contact: true,
          },
        };
      }
    }

    metrics.outcome = 'error';

    return {
      reply: {
        ...turn.reply,
        text: vi
          ? 'Chưa thể xác minh kết quả. Hãy thử lại hoặc liên hệ với chúng tôi.'
          : 'Unable to verify results. Please retry or contact us.',
        contact: true,
      },
    };
  }
}
