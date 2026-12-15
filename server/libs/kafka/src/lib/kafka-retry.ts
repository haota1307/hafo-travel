export type KafkaRetryOptions = Partial<KafkaRetryPolicy>;

export interface KafkaRetryPolicy {
  maxAttempts: number;
  initialDelayMs: number;
  maxDelayMs: number;
  multiplier: number;
  jitter: number;
}

export function resolveKafkaRetryPolicy(
  options: KafkaRetryOptions | undefined,
): KafkaRetryPolicy {
  const policy = {
    maxAttempts: options?.maxAttempts ?? 4,
    initialDelayMs: options?.initialDelayMs ?? 1000,
    maxDelayMs: options?.maxDelayMs ?? 30000,
    multiplier: options?.multiplier ?? 2,
    jitter: options?.jitter ?? 0.2,
  };

  if (!Number.isSafeInteger(policy.maxAttempts) || policy.maxAttempts < 1) {
    throw new Error(
      'Kafka handler retry maxAttempts must be a positive integer',
    );
  }

  for (const [name, value] of Object.entries({
    initialDelayMs: policy.initialDelayMs,
    maxDelayMs: policy.maxDelayMs,
  })) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
      throw new Error(
        `Kafka handler retry ${name} must be an integer between 1 and 2147483647`,
      );
    }
  }

  if (!Number.isFinite(policy.multiplier) || policy.multiplier < 1) {
    throw new Error('Kafka handler retry multiplier must be at least 1');
  }

  if (
    !Number.isFinite(policy.jitter) ||
    policy.jitter < 0 ||
    policy.jitter > 1
  ) {
    throw new Error('Kafka handler retry jitter must be between 0 and 1');
  }

  return policy;
}

export function kafkaRetryDelay(
  policy: KafkaRetryPolicy,
  attempt: number,
): number {
  const backoff = Math.min(
    policy.initialDelayMs * policy.multiplier ** (attempt - 1),
    policy.maxDelayMs,
  );
  const jitter = policy.jitter * (2 * Math.random() - 1);

  return Math.min(policy.maxDelayMs, Math.round(backoff * (1 + jitter)));
}
