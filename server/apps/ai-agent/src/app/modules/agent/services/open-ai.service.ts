import { Injectable } from '@nestjs/common';

import { envNumber } from '@common/utils/env-number.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { AgentRepository } from '@ai-agent/agent/repositories/agent.repository';

export function redact(text: string) {
  return text
    .replace(/[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/gu, '[email]')
    .replace(
      /(?<![\p{L}\d-])(?:\+\d{1,3}[\s.-]?)?(?:\(?\d\)?[ .-]?){8,13}\d(?![\p{L}\d-])/gu,
      '[phone]',
    );
}

export function safeJson(value: unknown) {
  return JSON.stringify(value, (_key, field) =>
    typeof field === 'string' ? redact(field) : field,
  );
}

export type TurnBudget = { remaining: number; context: GrpcCallContext };

export class TokenLimit extends Error {}

type ProviderResult = {
  data: { index: number; embedding: number[] }[];
  usage: {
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
  constructor(private readonly repository: AgentRepository) {}

  async respond(
    input: object[],
    instructions: string,
    tools: object[],
    budget: TurnBudget,
  ) {
    const model = process.env['AI_AGENT_MODEL'] || 'gpt-4.1-mini';
    const maxOutput = envNumber(
      'AI_AGENT_MAX_OUTPUT_TOKENS',
      600,
      undefined,
      16,
    );
    const body = {
      model,
      instructions,
      input,
      tools,
      parallel_tool_calls: false,
      store: false,
      max_output_tokens: maxOutput,
    };

    while (
      Buffer.byteLength(JSON.stringify(body)) + maxOutput >
      budget.remaining
    ) {
      const firstCall = input.findIndex((item) => 'call_id' in item);
      const messages = firstCall === -1 ? input.length : firstCall;

      if (messages > 1) {
        input.shift();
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
    return process.env['AI_AGENT_EMBEDDING_MODEL'] || 'text-embedding-3-small';
  }

  async embed(input: string[], budget: TurnBudget) {
    const body = {
      model: this.embeddingModel,
      dimensions: 512,
      input: input.map(redact),
    };

    if (Buffer.byteLength(JSON.stringify(body)) > budget.remaining) {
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

  private async request(
    path: string,
    body: { model: string },
    budget: TurnBudget,
  ) {
    const key = process.env['OPENAI_API_KEY'];

    if (!key) {
      throw new Error('Missing OpenAI configuration');
    }

    const timeout = AbortSignal.timeout(20000);
    const signal = budget.context.signal;
    const response = await fetch('https://api.openai.com/v1/' + path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + key,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    if (!response.ok) {
      throw new Error('OpenAI unavailable');
    }

    const result = (await response.json()) as ProviderResult;
    const input = result.usage.input_tokens ?? result.usage.prompt_tokens ?? 0;
    const output = result.usage.output_tokens ?? 0;
    budget.remaining -= input + output;
    await this.repository.recordUsage(
      budget.context.processId ?? 'sync',
      body.model,
      input,
      output,
    );

    return result;
  }
}
