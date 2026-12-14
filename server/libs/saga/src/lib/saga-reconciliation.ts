import { confirmCompensation, confirmFailure } from './saga-compensation';
import { confirmSuccess } from './saga-execution';
import {
  findInterventionTarget,
  recordIntervention,
} from './saga-intervention';
import type { SagaInterventionRequest } from './saga-run';
import { saveTransition } from './saga-store';
import type { SagaModuleOptions } from './saga.service';

export type SagaConfirmation<Result = unknown> = SagaInterventionRequest &
  (
    | { direction: 'execute'; outcome: 'succeeded'; result: Result }
    | { direction: 'execute'; outcome: 'failed' }
    | { direction: 'compensate'; outcome: 'succeeded' | 'failed' }
  );

export async function confirmOutcome(
  options: SagaModuleOptions,
  request: SagaConfirmation,
) {
  const target = await findInterventionTarget(options, request);
  const { direction, outcome } = request;

  if (
    target?.run.status !== 'reconciling' ||
    (outcome !== 'succeeded' && outcome !== 'failed')
  ) {
    return false;
  }

  const { run, progress, definition } = target;
  const now = (options.now ?? Date.now)();

  if (
    direction === 'compensate' &&
    target.step.compensate &&
    progress.compensation?.status === 'reconciling'
  ) {
    confirmCompensation(run, progress.compensation, definition, outcome, now);
  } else if (direction === 'execute' && progress.status === 'reconciling') {
    if (request.outcome === 'succeeded') {
      confirmSuccess(run, progress, request.result, now);
    } else {
      confirmFailure(run, progress, definition, now);
    }
  } else {
    return false;
  }

  recordIntervention(run, request, now, {
    action: 'confirm',
    direction,
    outcome,
  });

  return saveTransition(options, run, progress.compensation ?? progress);
}
