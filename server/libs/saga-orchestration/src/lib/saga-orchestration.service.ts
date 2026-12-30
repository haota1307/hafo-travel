import { randomUUID } from 'node:crypto';

import type {
  SagaDefinition,
  SagaSignal,
} from '@common/interfaces/saga/saga-step.interface';
import type {
  SagaInterventionRequest,
  SagaInstance,
} from '@common/schemas/saga.schema';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';

import {
  findInterventionTarget,
  recordIntervention,
} from './saga-intervention';
import {
  saveTransition,
  type SagaOrchestrationRepository,
  type SagaTransaction,
  type SagaTransition,
} from './saga-orchestration.repository';
import { mapSagaPage, type SagaListQuery } from './saga-list';
import { confirmOutcome, type SagaConfirmation } from './saga-reconciliation';
import {
  receiveSignal,
  recordDecision,
  type SagaDecision,
} from './saga-signal';

export interface SagaOrchestrationModuleOptions {
  repository: SagaOrchestrationRepository;
  definitions: readonly SagaDefinition[];
  now?: () => number;
  logger?: { log(event: SagaTransition): void };
  onIntervention?: (
    run: SagaInstance,
    transaction: SagaTransaction,
  ) => Promise<void>;
  leaseMs?: number;
  maxRetryDelayMs?: number;
  batchSize?: number;
  concurrency?: number;
  groupConcurrency?: number;
  worker?: { pollIntervalMs?: number };
}

export interface SagaStartOptions {
  references?: readonly string[];
  transaction?: SagaTransaction;
  idempotency?: { subject: string; key: string };
}

export interface SagaGroupOptions<ChildInput> extends Required<
  Omit<SagaStartOptions, 'references'>
> {
  references?: readonly string[];
  groupKey: string;
  childDefinition: SagaDefinition<ChildInput>;
  children: readonly {
    key: string;
    input: NoInfer<ChildInput>;
    references?: readonly string[];
  }[];
}

export class SagaStartConflictError extends Error {
  readonly code = IDEMPOTENCY_CONFLICT;

  constructor() {
    super('Saga start key already used with different input');
  }
}

export class SagaOrchestrationService {
  private readonly now;

  constructor(private readonly options: SagaOrchestrationModuleOptions) {
    this.now = options.now ?? Date.now;
  }

  async list(query: SagaListQuery) {
    return mapSagaPage(await this.options.repository.list(query));
  }

  confirm<Result>(
    request: SagaConfirmation<Result>,
    transaction?: SagaTransaction,
  ): Promise<boolean> {
    return confirmOutcome(this.options, request, transaction);
  }

  async retry(request: SagaInterventionRequest, transaction?: SagaTransaction) {
    const target = await findInterventionTarget(
      this.options,
      request,
      transaction,
    );

    if (
      target?.run.status !== 'reconciling' ||
      target.progress.status !== 'reconciling' ||
      !target.step.retry?.safe ||
      !target.step.retry.manual ||
      target.step.onUnknown !== 'resend'
    ) {
      return false;
    }

    const { run, progress } = target;
    const now = this.now();

    recordIntervention(run, request, now, {
      action: 'retry',
      direction: 'execute',
      outcome: 'scheduled',
    });
    delete progress.deadlineAt;
    delete progress.unknownReason;
    delete progress.error;
    delete progress.signalTokenFingerprint;
    progress.status = 'pending';
    run.status = 'running';
    run.dueAt = now;

    return saveTransition(this.options, run, progress, transaction);
  }

  async retryCompensation(
    request: SagaInterventionRequest,
    transaction?: SagaTransaction,
  ): Promise<boolean> {
    const target = await findInterventionTarget(
      this.options,
      request,
      transaction,
    );

    if (
      target?.run.status !== 'compensation_failed' ||
      target.progress.compensation?.status !== 'failed' ||
      !target.step.compensate
    ) {
      return false;
    }

    const { run, progress } = target;
    const now = this.now();

    recordIntervention(run, request, now, {
      action: 'retryCompensation',
      direction: 'compensate',
      outcome: 'scheduled',
    });
    progress.compensation = target.step.compensate.retry?.manual
      ? { status: 'pending', attempts: progress.compensation?.attempts }
      : { status: 'pending' };
    run.status = 'compensating';
    run.dueAt = now;

    return saveTransition(
      this.options,
      run,
      progress.compensation,
      transaction,
    );
  }

  private createRun<Input>(
    definition: SagaDefinition<Input>,
    input: NoInfer<Input>,
  ): SagaInstance {
    if (!this.options.definitions.includes(definition)) {
      throw new Error('Saga definition is not registered');
    }

    const now = this.now();

    return {
      id: randomUUID(),
      startedAt: now,
      updatedAt: now,
      references: [],
      name: definition.name,
      version: definition.version,
      input,
      revision: 0,
      dueAt: now,
      status: 'pending',
      steps: definition.steps.map(({ name }) => ({ name, status: 'pending' })),
    };
  }

  async start<Input>(
    definition: SagaDefinition<Input>,
    input: NoInfer<Input>,
    options?: SagaStartOptions,
  ): Promise<string> {
    return this.insert(this.createRun(definition, input), options);
  }

  async startGroup<Input, ChildInput>(
    definition: SagaDefinition<Input>,
    input: NoInfer<Input>,
    options: SagaGroupOptions<ChildInput>,
  ): Promise<string> {
    const { transaction, groupKey, childDefinition } = options;
    const children = [...options.children].sort((a, b) =>
      a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
    );

    if (
      !transaction ||
      !groupKey.trim() ||
      children.some(({ key }, i) => !key.trim() || key === children[i - 1]?.key)
    ) {
      throw new Error(
        'Expected a transaction, group key and unique child keys',
      );
    }

    const parent = this.createRun(definition, input);
    parent.groupKey = groupKey;
    parent.childCount = children.length;
    parent.pendingChildren = children.length;

    if (children.length) {
      parent.status = 'waiting';
      parent.dueAt = null;
    }

    const id = await this.insert(parent, options, {
      groupKey,
      childDefinition: childDefinition.name,
      children: children.map(({ key, input }) => ({ key, input })),
    });

    if (id === parent.id) {
      for (const { key, input, references } of children) {
        const child = this.createRun(childDefinition, input);
        child.references = [...new Set(references)];
        child.parentId = id;
        child.groupKey = groupKey;
        child.childKey = key;
        await this.options.repository.insert(child, transaction);
      }
    }

    return id;
  }

  children(parentId: string) {
    return this.options.repository.children(parentId);
  }

  private async insert(
    run: SagaInstance,
    options?: SagaStartOptions,
    group?: object,
  ): Promise<string> {
    run.references = [...new Set(options?.references)];

    if (options?.idempotency) {
      const { subject, key } = options.idempotency;

      run.startScope = fingerprintCreateInput({
        name: run.name,
        subject,
        key,
      });
      run.inputFingerprint = fingerprintCreateInput({
        input: run.input,
        group,
      });
    }

    const saved = await this.options.repository.insert(
      run,
      options?.transaction,
    );

    if (saved.inputFingerprint !== run.inputFingerprint) {
      throw new SagaStartConflictError();
    }

    return saved.id;
  }

  recordDecision(request: SagaDecision): Promise<boolean> {
    return recordDecision(request, this.options, this.now());
  }

  signal<Result>(signal: SagaSignal<Result>): Promise<boolean> {
    return receiveSignal(signal, this.options, this.now());
  }

  inspect(id: string) {
    return this.options.repository.find(id);
  }
}
