import { findDefinition } from './saga-definition';
import type {
  SagaIntervention,
  SagaInterventionRequest,
  SagaRun,
} from './saga-run';
import type { SagaModuleOptions } from './saga.service';

export async function findInterventionTarget(
  { store, definitions }: SagaModuleOptions,
  request: SagaInterventionRequest,
) {
  if (
    typeof request.runId !== 'string' ||
    typeof request.actor !== 'string' ||
    !request.actor.trim() ||
    typeof request.reason !== 'string' ||
    !request.reason.trim()
  ) {
    return null;
  }

  const run = await store.find(request.runId);

  if (!run || run.revision !== request.revision) {
    return null;
  }

  const definition = findDefinition(definitions, run);
  const index = run.steps.findIndex(({ name }) => name === request.step);
  const step = definition?.steps[index];

  if (!definition || !step || step.name !== request.step) {
    return null;
  }

  return { run, definition, progress: run.steps[index], step };
}

export function recordIntervention(
  run: SagaRun,
  { step, actor, reason, revision }: SagaInterventionRequest,
  at: number,
  decision: Pick<SagaIntervention, 'action' | 'direction' | 'outcome'>,
) {
  run.interventions ??= [];
  run.interventions.push({ step, actor, reason, revision, at, ...decision });
}
