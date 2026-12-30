import type { SagaRetryPolicy } from '@common/interfaces/saga/saga-step.interface';

interface Attempt {
  attempts: number;
  deadlineAt: number;
}

export function nextAttempt(
  progress: Partial<Attempt>,
  timeoutMs: number,
  now: number,
): Attempt {
  return {
    attempts: (progress.attempts ?? 0) + 1,
    deadlineAt: progress.deadlineAt ?? now + timeoutMs,
  };
}

export function canRetry(
  policy: SagaRetryPolicy | undefined,
  attempts: number,
) {
  return !!policy?.safe && attempts < (policy.maxAttempts ?? 3);
}

export function nextRetryAt(
  policy: SagaRetryPolicy | undefined,
  { attempts, deadlineAt }: Attempt,
  now: number,
  maxRetryDelayMs = 60_000,
) {
  if (!canRetry(policy, attempts)) {
    return null;
  }

  const retryAt = now + Math.min(1_000 * 2 ** (attempts - 1), maxRetryDelayMs);

  return retryAt < deadlineAt ? retryAt : null;
}
