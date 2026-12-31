import type { AssistantEvent } from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { Injectable } from '@nestjs/common';

import { AgentConfiguration } from '@ai-agent/config/agent.configuration';
import { countTokens as modernTokens } from 'gpt-tokenizer/encoding/o200k_base';
import { countTokens as classicTokens } from 'gpt-tokenizer/encoding/cl100k_base';
import { modelToEncodingMap } from 'gpt-tokenizer/mapping';
import type { TurnMetrics } from '@ai-agent/agent/domain/turn-metrics';
import type { GrpcReadContext } from '@common/utils/rpc.util';
import { AgentRepository } from '@ai-agent/agent/repositories/agent.repository';
import { redact } from '@ai-agent/agent/domain/contact-redaction';

export type TurnBudget = {
  remaining: number;
  emit?: (event: AssistantEvent) => void;
  context: GrpcReadContext;
  metrics?: TurnMetrics;
};

function estimate(body: { model: string }) {
  const encodings: Readonly<Record<string, string>> = modelToEncodingMap;
  const count =
    encodings[body.model] === 'cl100k_base' ||
    body.model.startsWith('text-embedding-')
      ? classicTokens
      : modernTokens;

  return count(JSON.stringify(body), { disallowedSpecial: new Set<string>() });
}

export class TokenLimit extends Error {}

type ProviderResult = {
  data: { index: number; embedding: number[] }[];
  usage: {
    input_tokens_details?: { cached_tokens?: number };
    input_tokens?: number;
    prompt_tokens?: number;
    output_tokens?: number;
  };
  output: (
    | { type: 'message'; content: { type: string; text?: string }[] }
    | {
        type: 'function_call';
        name: string;
        call_id: string;
        arguments: string;
      }
  )[];
  status?: string;
};

@Injectable()
export class OpenAiService {
  constructor(
    private readonly config: AgentConfiguration,
    private readonly repository: AgentRepository,
  ) {}

  async respond(
    input: object[],
    instructions: string,
    tools: object[],
    budget: TurnBudget,
  ) {
    const maxOutput = this.config.MAX_OUTPUT_TOKENS;
    const body = {
      model: this.config.MODEL,
      reasoning:
        this.config.MODEL === 'gpt-6-luna' ? { effort: 'none' } : undefined,
      instructions,
      input,
      tools,
      parallel_tool_calls: false,
      stream: budget.emit ? true : undefined,
      store: false,
      max_output_tokens: maxOutput,
    };

    while (estimate(body) + maxOutput > budget.remaining) {
      const firstCall = input.findIndex((item) => 'call_id' in item);
      const messages = firstCall === -1 ? input.length : firstCall;

      if (messages > 1) {
        input.shift();
        continue;
      }

      if (firstCall >= 0 && input.length - firstCall > 2) {
        input.splice(firstCall, 2);
        continue;
      }

      throw new TokenLimit();
    }

    const result = await this.request('responses', body, budget);

    if (result.status === 'incomplete' || budget.remaining < 0) {
      throw new TokenLimit();
    }

    return result.output;
  }

  get embeddingModel() {
    return this.config.EMBEDDING_MODEL;
  }

  async embed(input: string[], budget: TurnBudget) {
    const body = {
      model: this.embeddingModel,
      dimensions: 512,
      input: input.map(redact),
    };

    if (
      Number.isFinite(budget.remaining) &&
      estimate(body) > budget.remaining
    ) {
      throw new TokenLimit();
    }

    const result = await this.request('embeddings', body, budget);

    if (budget.remaining <= 0) {
      throw new TokenLimit();
    }
    if (
      result.data.length !== input.length ||
      result.data.some((item) => item.embedding.length !== 512)
    ) {
      throw new Error('Invalid embeddings');
    }

    return result.data
      .sort((a, b) => a.index - b.index)
      .map((item) => JSON.stringify(item.embedding));
  }

  private async readStream(response: Response, write: (delta: string) => void) {
    if (!response.body) {
      throw new Error('Missing response stream');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let marker = false;

    try {
      for (;;) {
        const { done, value } = await reader.read();

        if (done) {
          throw new Error('Incomplete provider stream');
        }

        const lines = (buffer + decoder.decode(value, { stream: true })).split(
          '\n',
        );
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data:')) {
            continue;
          }

          const event = JSON.parse(line.slice(5));

          if (
            event.type === 'response.completed' ||
            event.type === 'response.incomplete'
          ) {
            return event.response as ProviderResult;
          }
          if (event.type === 'response.failed' || event.type === 'error') {
            throw new Error('Provider stream failed');
          }
          if (
            event.type === 'response.output_text.delta' &&
            typeof event.delta === 'string'
          ) {
            let delta = '';

            for (const char of event.delta) {
              if (char === '\uE200') {
                marker = true;
              } else if (char === '\uE201') {
                marker = false;
              } else if (!marker) {
                delta += char;
              }
            }

            if (delta) {
              write(delta);
            }
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }

  private async request(
    path: string,
    body: { model: string },
    budget: TurnBudget,
  ) {
    const key = this.config.API_KEY;

    if (!key) {
      throw new Error('Missing OpenAI configuration');
    }

    const signal = budget.context.signal;
    const payload = JSON.stringify(body);
    let result: ProviderResult;
    const stream = { started: false };

    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(this.config.OPENAI_TIMEOUT_MS);

      if (budget.metrics) {
        if (path === 'responses') {
          budget.metrics.modelCalls++;
        } else {
          budget.metrics.embeddingCalls++;
        }
      }

      try {
        const response = await fetch('https://api.openai.com/v1/' + path, {
          method: 'POST',
          headers: {
            authorization: 'Bearer ' + key,
            'content-type': 'application/json',
          },
          body: payload,
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });

        if (!response.ok) {
          if ([408, 502, 503, 504].includes(response.status)) {
            throw new TypeError('Temporary provider failure');
          }

          throw new Error('OpenAI unavailable');
        }

        result =
          path === 'responses' && budget.emit
            ? await this.readStream(response, (delta) => {
                stream.started = true;
                budget.emit?.({ delta });
              })
            : ((await response.json()) as ProviderResult);
        break;
      } catch (error) {
        if (budget.metrics) {
          budget.metrics.errors++;
        }
        if (
          stream.started ||
          attempt ||
          signal?.aborted ||
          !(error instanceof TypeError || timeout.aborted)
        ) {
          throw error;
        }
      }
    }

    const input = result.usage.input_tokens ?? result.usage.prompt_tokens ?? 0;
    const output = result.usage.output_tokens ?? 0;
    budget.remaining -= input + output;
    budget.metrics?.usage(
      body.model,
      input,
      output,
      result.usage.input_tokens_details?.cached_tokens ?? 0,
    );
    await this.repository.recordUsage(
      budget.context.processId ?? 'sync',
      body.model,
      input,
      output,
    );

    return result;
  }
}
