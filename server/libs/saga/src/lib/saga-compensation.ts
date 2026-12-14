import { commandContext, runCommand, type WorkerContext } from './saga-command';
import type { SagaDefinition } from './saga-definition';
import type {
  SagaCompensationProgress,
  SagaRun,
  SagaStepProgress,
} from './saga-run';
import { saveTransition } from './saga-store';

function scheduleCompensation(
  run: SagaRun,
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
  run: SagaRun,
  progress: SagaStepProgress,
  definition: SagaDefinition,
  now: number,
) {
  progress.status = 'failed';
  scheduleCompensation(run, definition, now, 'failed');
}

export function confirmCompensation(
  run: SagaRun,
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
  run: SagaRun,
  definition: SagaDefinition,
  options: WorkerContext,
) {
  const index = run.steps.findIndex(
    ({ compensation }) =>
      compensation?.status === 'pending' ||
      compensation?.status === 'running' ||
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

  confirmCompensation(
    run,
    compensation,
    definition,
    response.status,
    response.finishedAt,
  );
  await saveTransition(options, run, compensation);
}
