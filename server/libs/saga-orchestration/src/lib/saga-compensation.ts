import { WAIT_FOR_SIGNAL } from '@common/interfaces/saga/saga-step.interface';
import type { SagaDefinition } from '@common/interfaces/saga/saga-step.interface';
import type {
  SagaCompensationProgress,
  SagaInstance,
  SagaStepData,
} from '@common/schemas/saga.schema';

import { commandContext, runCommand, type WorkerContext } from './saga-command';
import { saveTransition } from './saga-orchestration.repository';

function scheduleCompensation(
  run: SagaInstance,
  definition: SagaDefinition,
  now: number,
  finished: 'failed' | 'compensated',
) {
  const index = run.steps.findLastIndex(
    (step, index) =>
      step.status === 'succeeded' &&
      !step.compensation &&
      definition.steps[index]?.compensate !== undefined,
  );

  if (index === -1) {
    run.status = finished;
    run.dueAt = null;

    return;
  }

  run.steps[index].compensation = { status: 'pending' };
  run.status = 'compensating';
  run.dueAt = now;
}

export function confirmFailure(
  run: SagaInstance,
  progress: SagaStepData,
  definition: SagaDefinition,
  now: number,
) {
  progress.status = 'failed';
  scheduleCompensation(run, definition, now, 'failed');
}

export function confirmCompensation(
  run: SagaInstance,
  compensation: SagaCompensationProgress,
  definition: SagaDefinition,
  status: 'failed' | 'succeeded',
  now: number,
) {
  compensation.status = status;

  if (status === 'failed') {
    run.status = 'compensation_failed';
    run.dueAt = null;

    return;
  }

  scheduleCompensation(run, definition, now, 'compensated');
}

export async function processCompensation(
  run: SagaInstance,
  definition: SagaDefinition,
  options: WorkerContext,
) {
  const index = run.steps.findIndex(
    ({ compensation }) =>
      compensation?.status === 'pending' ||
      compensation?.status === 'running' ||
      compensation?.status === 'waiting' ||
      compensation?.status === 'verifying',
  );
  const progress = run.steps[index];
  const step = definition.steps[index];
  const compensation = progress?.compensation;
  const command = step?.compensate;

  if (!compensation || !command || step.name !== progress.name) {
    return;
  }

  const context = {
    ...commandContext(run, step.name, 'compensate'),
    result: progress.result,
  };
  const response = await runCommand(
    run,
    compensation,
    command,
    context,
    options,
  );

  if (!response) {
    return;
  }

  if (response.status === 'succeeded' && response.result === WAIT_FOR_SIGNAL) {
    compensation.status = 'waiting';
    run.dueAt = response.deadlineAt;
    await saveTransition(options, run, compensation);

    return;
  }

  confirmCompensation(
    run,
    compensation,
    definition,
    response.status,
    response.finishedAt,
  );
  await saveTransition(options, run, compensation);
}
