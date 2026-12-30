import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type SagaCommandPolicy,
  type SagaUnknownPolicy,
} from '@common/interfaces/saga/saga-step.interface';
import type {
  SagaCompensationProgress,
  SagaInstance,
  SagaStepData,
} from '@common/schemas/saga.schema';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';

import { SagaRejectedError, SagaTransientError } from './saga-definition';
import {
  saveTransition,
  type SagaLease,
} from './saga-orchestration.repository';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';
import { canRetry, nextAttempt, nextRetryAt } from './saga-retry';

export interface WorkerContext extends SagaOrchestrationModuleOptions {
  shutdown: AbortSignal;
  lease?: SagaLease;
}

export function commandContext(
  run: SagaInstance,
  name: string,
  direction: 'execute' | 'compensate',
) {
  return {
    input: run.input,
    runId: run.id,
    commandKey: `${run.id}:${name}:${direction}`,
    results: Object.fromEntries(
      run.steps
        .filter(({ status }) => status === 'succeeded')
        .map(({ name, result }) => [name, result]),
    ),
  };
}

type CommandProgress = SagaStepData | SagaCompensationProgress;

async function markUnknown(
  run: SagaInstance,
  progress: CommandProgress,
  options: WorkerContext,
) {
  progress.status = 'reconciling';
  run.status = 'reconciling';
  run.dueAt = null;

  await saveTransition(options, run, progress);
}

async function dispatch<Result>(
  execute: () => Promise<Result>,
  remainingMs: number,
  shutdown: AbortSignal,
) {
  const completed = new AbortController();
  const signal = AbortSignal.any([shutdown, completed.signal]);
  const expired = delay(remainingMs, undefined, { signal }).catch(
    () => undefined,
  );

  try {
    return await Promise.race([
      execute().then((result) => ({ result })),
      expired,
    ]);
  } catch (error) {
    return { error };
  } finally {
    completed.abort();
  }
}

async function claimAndDispatch<Result>(
  run: SagaInstance,
  progress: CommandProgress,
  leaseUntil: number,
  execute: () => Promise<Result>,
  options: WorkerContext,
) {
  const { now = Date.now, shutdown } = options;

  run.dueAt = leaseUntil;

  if (!(await saveTransition(options, run, progress)) || shutdown.aborted) {
    return;
  }

  options.lease = { until: leaseUntil, now: options.now };
  run.revision++;

  const remainingMs = leaseUntil - now();

  if (remainingMs <= 0) {
    return;
  }

  const response = await dispatch(execute, remainingMs, shutdown);
  const finishedAt = now();

  if (shutdown.aborted || finishedAt >= leaseUntil) {
    return;
  }

  return { response, finishedAt };
}

async function resolveUnknown<Context, Result>(
  run: SagaInstance,
  progress: CommandProgress,
  policy: SagaUnknownPolicy<Context, Result> | undefined,
  context: Context,
  options: WorkerContext,
) {
  if (typeof policy !== 'object') {
    await markUnknown(run, progress, options);

    return;
  }

  const { now = Date.now, leaseMs = 30_000 } = options;

  progress.status = 'verifying';

  const lookup = await claimAndDispatch(
    run,
    progress,
    now() + leaseMs,
    () => policy.verify(context),
    options,
  );

  if (!lookup) {
    return;
  }

  const { response, finishedAt } = lookup;
  const verified =
    response && 'result' in response ? response.result : undefined;

  if (verified?.status === 'succeeded') {
    return {
      status: 'succeeded',
      result: verified.result,
      finishedAt,
      deadlineAt: progress.deadlineAt ?? finishedAt,
    } as const;
  }
  if (verified?.status === 'failed') {
    return { status: 'failed', finishedAt } as const;
  }

  await markUnknown(run, progress, options);

  return;
}

export async function runCommand<Context, Result>(
  run: SagaInstance,
  progress: CommandProgress,
  step: SagaCommandPolicy & {
    execute(context: Context & { signalToken: string }): Promise<unknown>;
    onUnknown?: SagaUnknownPolicy<Context, Result>;
  },
  context: Context,
  options: WorkerContext,
) {
  const { now = Date.now, leaseMs = 30_000 } = options;
  const startedAt = now();
  const attempt = nextAttempt(progress, step.timeoutMs, startedAt);
  const expired = startedAt >= attempt.deadlineAt;
  const manualRetry =
    'name' in progress &&
    step.retry?.safe &&
    step.retry.manual &&
    step.onUnknown === 'resend';

  function needsResolution(retryAvailable: boolean) {
    return (
      progress.unknownReason && (step.onUnknown !== 'resend' || !retryAvailable)
    );
  }

  if (progress.status === 'verifying') {
    await markUnknown(run, progress, options);

    return;
  }
  if (progress.status === 'waiting') {
    progress.unknownReason = 'signal_timeout';

    return resolveUnknown(run, progress, step.onUnknown, context, options);
  }
  if (progress.status === 'running') {
    progress.unknownReason ??= 'lease_expired';
  }

  if (
    needsResolution(!expired && canRetry(step.retry, progress.attempts ?? 0))
  ) {
    return resolveUnknown(run, progress, step.onUnknown, context, options);
  }
  if (expired) {
    progress.error = 'expired';

    if (manualRetry) {
      await markUnknown(run, progress, options);

      return;
    }

    return { status: 'failed', finishedAt: startedAt } as const;
  }

  const leaseUntil = Math.min(attempt.deadlineAt, startedAt + leaseMs);
  const signalToken = randomUUID();

  if ('name' in progress) {
    progress.signalTokenFingerprint = fingerprintCreateInput({ signalToken });
  }

  Object.assign(progress, attempt);
  delete progress.error;
  progress.status = 'running';

  const delivery = await claimAndDispatch(
    run,
    progress,
    leaseUntil,
    () => step.execute({ ...context, signalToken }),
    options,
  );

  if (!delivery?.response) {
    return;
  }

  const { response, finishedAt } = delivery;

  if ('name' in progress) {
    delete progress.signalTokenFingerprint;
  }

  if ('result' in response) {
    return {
      status: 'succeeded',
      result: response.result,
      finishedAt,
      deadlineAt: attempt.deadlineAt,
    } as const;
  }

  if (response.error instanceof SagaRejectedError) {
    progress.error = 'rejected';

    return { status: 'failed', finishedAt } as const;
  }
  if (response.error instanceof SagaTransientError) {
    progress.error = 'transient';
  } else {
    progress.unknownReason = 'response_lost';
  }

  run.dueAt = nextRetryAt(
    step.retry,
    attempt,
    finishedAt,
    options.maxRetryDelayMs,
  );

  if (needsResolution(run.dueAt !== null)) {
    return resolveUnknown(run, progress, step.onUnknown, context, options);
  }
  if (run.dueAt === null) {
    if (manualRetry) {
      await markUnknown(run, progress, options);

      return;
    }

    return { status: 'failed', finishedAt } as const;
  }

  progress.status = 'pending';
  await saveTransition(options, run, progress);

  return;
}
