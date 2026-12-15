import { Logger } from '@nestjs/common';
import type { ClientSession } from 'mongoose';
import type { EntityManager } from 'typeorm';

import {
  terminalStatuses,
  type SagaCompensationProgress,
  type SagaInstance,
  type SagaSignalTrace,
  type SagaStepData,
} from '@common/schemas/saga.schema';

import { findDefinition } from './saga-definition';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

const defaultRetentionMs = 30 * 86_400_000;
const defaultLogger = new Logger('Saga');

export interface SagaLease {
  until: number;
  now?: () => number;
}

export interface SagaTransition {
  runId: string;
  step: string;
  status: SagaInstance['status'];
  direction: 'execute' | 'compensate';
  stepStatus: SagaStepData['status'];
}

export async function saveTransition(
  {
    repository,
    logger = defaultLogger,
    now = Date.now,
    definitions,
    lease,
  }: SagaOrchestrationModuleOptions & { lease?: SagaLease },
  run: SagaInstance,
  progress: SagaStepData | SagaCompensationProgress,
) {
  if (terminalStatuses.includes(run.status)) {
    const definition = findDefinition(definitions, run);

    run.expiresAt = now() + (definition?.retentionMs ?? defaultRetentionMs);
  }

  if (!(await repository.save(run, lease))) {
    return false;
  }

  const step =
    'name' in progress
      ? progress
      : run.steps.find((item) => item.compensation === progress);

  if (!step) {
    return true;
  }

  const event: SagaTransition = {
    runId: run.id,
    step: step.name,
    status: run.status,
    direction: step === progress ? 'execute' : 'compensate',
    stepStatus: progress.status,
  };

  void Promise.resolve()
    .then(() => logger.log(event))
    .catch(() =>
      defaultLogger.warn('Could not log a committed saga transition'),
    );

  return true;
}

export type SagaTransaction = EntityManager | ClientSession;

export type SagaDefinitionKey = Pick<SagaInstance, 'name' | 'version'>;

export abstract class SagaOrchestrationRepository {
  abstract insert(
    run: SagaInstance,
    transaction?: SagaTransaction,
  ): Promise<Pick<SagaInstance, 'id' | 'inputFingerprint'>>;

  abstract find(id: string): Promise<SagaInstance | null>;

  abstract due(
    now: number,
    definitions: readonly SagaDefinitionKey[],
  ): Promise<SagaInstance[]>;

  abstract cleanup(now: number): Promise<number>;

  abstract save(run: SagaInstance, lease?: SagaLease): Promise<boolean>;

  abstract traceSignal(id: string, trace: SagaSignalTrace): Promise<void>;
}
