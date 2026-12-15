import { type SagaSignal } from '@common/interfaces/saga/saga-step.interface';
import type {
  SagaSignalTrace,
  SagaStepData,
} from '@common/schemas/saga.schema';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';

import { confirmFailure } from './saga-compensation';
import { findDefinition } from './saga-definition';
import { confirmSuccess } from './saga-execution';
import { saveTransition } from './saga-orchestration.repository';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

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

    if (!progress?.attempts || progress.deadlineAt === undefined) {
      return false;
    }

    const responseLost = progress.unknownReason === 'response_lost';
    const awaitingResend = progress.status === 'pending' && responseLost;
    const active =
      (run.status === 'waiting' && progress.status === 'waiting') ||
      (run.status === 'running' &&
        (progress.status === 'running' || awaitingResend));

    if (!active || receivedAt >= progress.deadlineAt) {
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
