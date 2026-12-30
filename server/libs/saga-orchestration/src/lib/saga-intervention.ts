import type {
  SagaIntervention,
  SagaInterventionRequest,
  SagaInstance,
} from '@common/schemas/saga.schema';

import { findDefinition } from './saga-definition';
import type { SagaTransaction } from './saga-orchestration.repository';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

export async function findInterventionTarget(
  { repository, definitions }: SagaOrchestrationModuleOptions,
  request: SagaInterventionRequest,
  transaction?: SagaTransaction,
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

  const run = await repository.find(request.runId, transaction);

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
  run: SagaInstance,
  { step, actor, reason, revision }: SagaInterventionRequest,
  at: number,
  decision: Pick<SagaIntervention, 'action' | 'direction' | 'outcome'>,
) {
  run.interventions ??= [];
  run.interventions.push({ step, actor, reason, revision, at, ...decision });
}
