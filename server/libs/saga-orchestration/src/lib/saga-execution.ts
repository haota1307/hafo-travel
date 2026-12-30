import { WAIT_FOR_SIGNAL } from '@common/interfaces/saga/saga-step.interface';
import type { SagaInstance, SagaStepData } from '@common/schemas/saga.schema';

import { commandContext, runCommand, type WorkerContext } from './saga-command';
import { confirmFailure, processCompensation } from './saga-compensation';
import { findDefinition } from './saga-definition';
import { saveTransition } from './saga-orchestration.repository';

function advance(run: SagaInstance, progress: SagaStepData, now: number) {
  if (progress === run.steps.at(-1)) {
    run.status = 'succeeded';
    run.result = progress.result;
    run.dueAt = null;
  } else {
    run.status = 'running';
    run.dueAt = now;
  }
}

export function confirmSuccess(
  run: SagaInstance,
  progress: SagaStepData,
  result: unknown,
  now: number,
) {
  progress.result = result;
  progress.status = 'succeeded';
  advance(run, progress, now);
}

export async function processRun(run: SagaInstance, options: WorkerContext) {
  const { definitions, now = Date.now, shutdown } = options;

  if (shutdown.aborted) {
    return;
  }

  const definition = findDefinition(definitions, run);

  if (!definition) {
    return;
  }
  if (run.status === 'compensating') {
    return processCompensation(run, definition, options);
  }

  const index = run.steps.findIndex(
    ({ status }) => status !== 'succeeded' && status !== 'skipped',
  );
  const progress = run.steps[index];
  const step = definition.steps[index];

  if (!progress || step?.name !== progress.name) {
    return;
  }
  if (
    !['pending', 'running', 'waiting', 'verifying'].includes(progress.status)
  ) {
    return;
  }

  const context = commandContext(run, step.name, 'execute');

  run.status = 'running';

  if (!progress.attempts && step.when && !step.when(context)) {
    progress.status = 'skipped';
    advance(run, progress, now());
    await saveTransition(options, run, progress);

    return;
  }

  const response = await runCommand(run, progress, step, context, options);

  if (!response) {
    return;
  }

  if (response.status === 'failed') {
    confirmFailure(run, progress, definition, response.finishedAt);
  } else if (response.result === WAIT_FOR_SIGNAL) {
    progress.status = 'waiting';
    run.status = 'waiting';
    run.dueAt = step.supersedes ? null : response.deadlineAt;
  } else {
    confirmSuccess(run, progress, response.result, response.finishedAt);
  }

  await saveTransition(options, run, progress);
}
