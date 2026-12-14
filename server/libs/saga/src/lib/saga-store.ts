import { Logger } from '@nestjs/common';
import type { ClientSession } from 'mongoose';
import type { EntityManager } from 'typeorm';

import { findDefinition } from './saga-definition';
import {
  terminalStatuses,
  type SagaCompensationProgress,
  type SagaRun,
  type SagaSignalTrace,
  type SagaStepProgress,
} from './saga-run';
import type { SagaModuleOptions } from './saga.service';

const defaultRetentionMs = 30 * 86_400_000;
const defaultLogger = new Logger('Saga');

export interface SagaLease {
  until: number;
  now?: () => number;
}

export interface SagaTransition {
  runId: string;
  step: string;
  status: SagaRun['status'];
  direction: 'execute' | 'compensate';
  stepStatus: SagaStepProgress['status'];
}

export async function saveTransition(
  {
    store,
    logger = defaultLogger,
    now = Date.now,
    definitions,
    lease,
  }: SagaModuleOptions & { lease?: SagaLease },
  run: SagaRun,
  progress: SagaStepProgress | SagaCompensationProgress,
) {
  if (terminalStatuses.includes(run.status)) {
    const definition = findDefinition(definitions, run);

    run.expiresAt = now() + (definition?.retentionMs ?? defaultRetentionMs);
  }

  if (!(await store.save(run, lease))) {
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

export type SagaDefinitionKey = Pick<SagaRun, 'name' | 'version'>;

export interface SagaStore {
  insert(
    run: SagaRun,
    transaction?: SagaTransaction,
  ): Promise<Pick<SagaRun, 'id' | 'inputFingerprint'>>;

  find(id: string): Promise<SagaRun | null>;

  due(
    now: number,
    definitions: readonly SagaDefinitionKey[],
  ): Promise<SagaRun[]>;

  cleanup(now: number): Promise<number>;

  save(run: SagaRun, lease?: SagaLease): Promise<boolean>;

  traceSignal(id: string, trace: SagaSignalTrace): Promise<void>;
}
