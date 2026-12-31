export class TurnMetrics {
  readonly started = Date.now();
  modelCalls = 0;
  embeddingCalls = 0;
  toolCalls = 0;
  grpcCalls = 0;
  inputTokens = 0;
  outputTokens = 0;
  estimatedUsd: number | null = 0;
  cacheHits = 0;
  cacheReads = 0;
  errors = 0;
  outcome = 'success';
  tools: { name: string; durationMs: number; cached: boolean }[] = [];

  usage(model: string, input: number, output: number, cached: number) {
    this.inputTokens += input;
    this.outputTokens += output;

    if (this.estimatedUsd === null) {
      return;
    }
    if (model === 'gpt-4.1-mini' || model === 'gpt-4.1-mini-2025-04-14') {
      this.estimatedUsd +=
        ((input - cached) * 0.4 + cached * 0.1 + output * 1.6) / 1_000_000;
    } else if (model === 'gpt-6-luna') {
      this.estimatedUsd +=
        ((input - cached) * 0.1 + cached * 0.01 + output * 0.5) / 1_000_000;
    } else if (model === 'text-embedding-3-small') {
      this.estimatedUsd += (input * 0.02) / 1_000_000;
    } else {
      this.estimatedUsd = null;
    }
  }
}
