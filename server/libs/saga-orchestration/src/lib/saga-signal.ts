import { type SagaSignal } from '@common/interfaces/saga/saga-step.interface';
import type {
  SagaSignalTrace,
  SagaStepData,
} from '@common/schemas/saga.schema';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';

import { commandContext } from './saga-command';
import { confirmFailure, confirmCompensation } from './saga-compensation';
import { findDefinition } from './saga-definition';
import { confirmSuccess } from './saga-execution';
import {
  saveTransition,
  type SagaTransaction,
} from './saga-orchestration.repository';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

export interface SagaDecision {
  transaction: SagaTransaction;
  runId: string;
  step: string;
  result: unknown;
}

export async function recordDecision(
  { transaction, runId, step, result }: SagaDecision,
  options: SagaOrchestrationModuleOptions,
  now: number,
) {
  const run = await options.repository.find(runId, transaction);

  if (
    !run ||
    run.pendingChildren ||
    !['pending', 'running', 'waiting', 'reconciling'].includes(run.status)
  ) {
    return false;
  }

  const definition = findDefinition(options.definitions, run);
  const index = run.steps.findIndex(({ name }) => name === step);
  const target = definition?.steps[index];
  const progress = run.steps[index];

  if (
    !definition ||
    !target?.supersedes ||
    target.name !== step ||
    ['succeeded', 'skipped', 'failed'].includes(progress.status)
  ) {
    return false;
  }

  for (const previous of run.steps.slice(0, index)) {
    if (previous.status === 'succeeded' || previous.status === 'skipped') {
      continue;
    }
    if (!target.supersedes.includes(previous.name)) {
      return false;
    }

    delete previous.signalTokenFingerprint;
    previous.status = 'skipped';
  }

  delete progress.signalTokenFingerprint;
  confirmSuccess(run, progress, result, now);

  for (const next of definition.steps.slice(index + 1)) {
    if (!next.when || next.when(commandContext(run, next.name, 'execute'))) {
      break;
    }

    const skipped = run.steps.find((item) => item.name === next.name);

    if (!skipped || skipped.status !== 'pending') {
      return false;
    }

    skipped.status = 'skipped';

    if (skipped === run.steps.at(-1)) {
      run.status = 'succeeded';
      run.dueAt = null;
      run.result = result;
    }
  }

  return saveTransition(options, run, progress, transaction);
}

function signalTrace(
  signal: SagaSignal,
  progress: SagaStepData,
  receivedAt: number,
): SagaSignalTrace | undefined {
  const { step, signalId, status } = signal;
  const result = status === 'succeeded' ? signal.result : undefined;
  const fingerprint = fingerprintCreateInput({ status, result });
  const conflict =
    (progress.status === 'failed' && status !== 'rejected') ||
    (progress.status === 'succeeded' &&
      fingerprint !==
        fingerprintCreateInput({
          status: progress.status,
          result: progress.result,
        }));

  if (!conflict && progress.signalId === signalId) {
    return;
  }

  return {
    step,
    signalId,
    status,
    fingerprint,
    reason: conflict ? 'conflict' : 'late',
    receivedAt,
  };
}

export async function receiveSignal(
  signal: SagaSignal,
  options: SagaOrchestrationModuleOptions,
  receivedAt: number,
): Promise<boolean> {
  const { repository, definitions } = options;
  const { runId, step, signalId, signalToken, status } = signal;

  if (
    typeof runId !== 'string' ||
    typeof signalId !== 'string' ||
    !signalId.trim() ||
    (status !== 'succeeded' && status !== 'rejected')
  ) {
    return false;
  }

  while (true) {
    const run = await repository.find(runId);

    if (!run) {
      return false;
    }

    const index = run.steps.findIndex(({ name }) => name === step);
    const progress = run.steps[index];

    if (signal.direction === 'compensate') {
      const compensation = progress?.compensation;
      const definition = findDefinition(definitions, run);

      if (
        !definition?.steps[index]?.compensate ||
        definition.steps[index].name !== step ||
        run.status !== 'compensating' ||
        !compensation?.deadlineAt ||
        receivedAt >= compensation.deadlineAt ||
        (compensation.status !== 'waiting' &&
          !(
            compensation.status === 'running' &&
            signalToken &&
            compensation.signalTokenFingerprint ===
              fingerprintCreateInput({ signalToken })
          ))
      ) {
        return false;
      }

      compensation.signalId = signalId;
      delete compensation.signalTokenFingerprint;
      confirmCompensation(
        run,
        compensation,
        definition,
        status === 'succeeded' ? 'succeeded' : 'failed',
        receivedAt,
      );

      if (await saveTransition(options, run, compensation)) {
        return true;
      }

      continue;
    }

    if (
      progress?.status !== 'succeeded' &&
      (!progress?.attempts || progress.deadlineAt === undefined)
    ) {
      return false;
    }

    const responseLost = progress.unknownReason === 'response_lost';
    const awaitingResend = progress.status === 'pending' && responseLost;
    const active =
      (run.status === 'waiting' && progress.status === 'waiting') ||
      (run.status === 'running' &&
        (progress.status === 'running' || awaitingResend));

    if (
      !active ||
      progress.deadlineAt === undefined ||
      receivedAt >= progress.deadlineAt
    ) {
      const trace = signalTrace(signal, progress, receivedAt);

      if (trace) {
        await repository.traceSignal(runId, trace);
      }

      return false;
    }

    if (
      progress.status === 'running' &&
      !responseLost &&
      (typeof signalToken !== 'string' ||
        progress.signalTokenFingerprint !==
          fingerprintCreateInput({ signalToken }))
    ) {
      return false;
    }

    const definition = findDefinition(definitions, run);

    if (!definition || definition.steps[index]?.name !== step) {
      return false;
    }

    delete progress.signalTokenFingerprint;
    progress.signalId = signalId;

    if (status === 'succeeded') {
      confirmSuccess(run, progress, signal.result, receivedAt);
    } else {
      confirmFailure(run, progress, definition, receivedAt);
    }

    if (await saveTransition(options, run, progress)) {
      return true;
    }
  }
}
