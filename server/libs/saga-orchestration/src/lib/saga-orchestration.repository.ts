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

import {
  interventionStatuses,
  type SagaListQuery,
  type SagaRunPage,
} from './saga-list';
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
    onIntervention,
    lease,
  }: SagaOrchestrationModuleOptions & { lease?: SagaLease },
  run: SagaInstance,
  progress: SagaStepData | SagaCompensationProgress,
  transaction?: SagaTransaction,
) {
  let afterSave: SagaAfterSave | undefined;

  run.updatedAt = now();

  for (const step of run.steps) {
    const command = step.compensation ?? step;
    const direction = command === step ? 'execute' : 'compensate';
    const previous = step.history?.at(-1);
    const attempt = command.attempts ?? 0;

    if (!previous && command.status === 'pending' && !attempt) {
      continue;
    }
    if (
      previous?.direction === direction &&
      previous.status === command.status &&
      previous.attempt === attempt
    ) {
      continue;
    }

    const transition = {
      at: run.updatedAt,
      direction,
      status: command.status,
      attempt,
    } as const;
    const error = ['failed', 'pending', 'reconciling', 'verifying'].includes(
      command.status,
    )
      ? (command.error ?? command.unknownReason)
      : undefined;

    step.history ??= [];
    step.history.push(error ? { ...transition, error } : transition);
  }

  if ('name' in progress && progress.status === 'succeeded') {
    const step = findDefinition(definitions, run)?.steps.find(
      ({ name }) => name === progress.name,
    );

    if (step?.references) {
      run.references = [
        ...new Set([
          ...(run.references ?? []),
          ...step.references(progress.result),
        ]),
      ];
    }
  }

  if (run.parentId && run.status === 'succeeded') {
    const parentId = run.parentId;

    afterSave = async (tx) => {
      const parent = await repository.find(parentId, tx);

      if (!parent?.pendingChildren || parent.status !== 'waiting') {
        throw new Error('Expected a parent waiting for this child');
      }

      parent.updatedAt = Math.max(parent.updatedAt, run.updatedAt);
      parent.pendingChildren--;

      if (!parent.pendingChildren) {
        parent.status = 'pending';
        parent.dueAt = now();
      }

      if (!(await repository.save(parent, undefined, tx))) {
        throw new Error('Could not update parent progress');
      }
    };
  }

  if (!run.parentId && terminalStatuses.includes(run.status)) {
    const definition = findDefinition(definitions, run);

    const expiresAt =
      run.updatedAt + (definition?.retentionMs ?? defaultRetentionMs);
    run.expiresAt = expiresAt;

    if (run.childCount) {
      afterSave = (tx) => repository.expireChildren(run.id, expiresAt, tx);
    }
  }

  if (onIntervention && interventionStatuses.includes(run.status)) {
    afterSave = (tx) =>
      onIntervention({ ...run, revision: run.revision + 1 }, tx);
  }

  if (!(await repository.save(run, lease, transaction, afterSave))) {
    return false;
  }

  if (transaction) {
    return true;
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

export type SagaAfterSave = (transaction: SagaTransaction) => Promise<void>;

export type SagaDefinitionKey = Pick<SagaInstance, 'name' | 'version'>;

export abstract class SagaOrchestrationRepository {
  abstract insert(
    run: SagaInstance,
    transaction?: SagaTransaction,
  ): Promise<Pick<SagaInstance, 'id' | 'inputFingerprint'>>;

  abstract find(
    id: string,
    transaction?: SagaTransaction,
  ): Promise<SagaInstance | null>;

  abstract list(query: SagaListQuery): Promise<SagaRunPage>;

  abstract children(parentId: string): Promise<SagaInstance[]>;

  abstract expireChildren(
    parentId: string,
    expiresAt: number,
    transaction: SagaTransaction,
  ): Promise<void>;

  abstract due(
    now: number,
    definitions: readonly SagaDefinitionKey[],
    batchSize?: number,
  ): Promise<SagaInstance[]>;

  abstract cleanup(now: number): Promise<number>;

  abstract save(
    run: SagaInstance,
    lease?: SagaLease,
    transaction?: SagaTransaction,
    afterSave?: SagaAfterSave,
  ): Promise<boolean>;

  abstract traceSignal(id: string, trace: SagaSignalTrace): Promise<void>;
}
