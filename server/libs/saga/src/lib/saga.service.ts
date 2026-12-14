import { randomUUID } from 'node:crypto';

import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
} from '@common/utils/create-idempotency.util';
import type { SagaDefinition, SagaSignal } from './saga-definition';
import {
  findInterventionTarget,
  recordIntervention,
} from './saga-intervention';
import { confirmOutcome, type SagaConfirmation } from './saga-reconciliation';
import type { SagaInterventionRequest, SagaRun } from './saga-run';
import { receiveSignal } from './saga-signal';
import {
  saveTransition,
  type SagaStore,
  type SagaTransaction,
  type SagaTransition,
} from './saga-store';

export interface SagaModuleOptions {
  store: SagaStore;
  definitions: readonly SagaDefinition[];
  now?: () => number;
  logger?: { log(event: SagaTransition): void };
  leaseMs?: number;
  worker?: { pollIntervalMs: number };
}

export interface SagaStartOptions {
  transaction?: SagaTransaction;
  idempotency?: { subject: string; key: string };
}

export class SagaStartConflictError extends Error {
  readonly code = IDEMPOTENCY_CONFLICT;

  constructor() {
    super('Saga start key already used with different input');
  }
}

export class SagaService {
  private readonly now;

  constructor(private readonly options: SagaModuleOptions) {
    this.now = options.now ?? Date.now;
  }

  confirm<Result>(request: SagaConfirmation<Result>): Promise<boolean> {
    return confirmOutcome(this.options, request);
  }

  async retryCompensation(request: SagaInterventionRequest): Promise<boolean> {
    const target = await findInterventionTarget(this.options, request);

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
    });
    progress.compensation = { status: 'pending' };
    run.status = 'compensating';
    run.dueAt = now;

    return saveTransition(this.options, run, progress.compensation);
  }

  async start<Input>(
    definition: SagaDefinition<Input>,
    input: NoInfer<Input>,
    options?: SagaStartOptions,
  ): Promise<string> {
    if (!this.options.definitions.includes(definition)) {
      throw new Error('Saga definition is not registered');
    }

    const run: SagaRun = {
      id: randomUUID(),
      name: definition.name,
      version: definition.version,
      input,
      revision: 0,
      dueAt: this.now(),
      status: 'pending',
      steps: definition.steps.map(({ name }) => ({ name, status: 'pending' })),
    };

    if (options?.idempotency) {
      const { subject, key } = options.idempotency;

      run.startScope = fingerprintCreateInput({
        name: definition.name,
        subject,
        key,
      });
      run.inputFingerprint = fingerprintCreateInput({ input });
    }

    const saved = await this.options.store.insert(run, options?.transaction);

    if (saved.inputFingerprint !== run.inputFingerprint) {
      throw new SagaStartConflictError();
    }

    return saved.id;
  }

  signal<Result>(signal: SagaSignal<Result>): Promise<boolean> {
    return receiveSignal(signal, this.options, this.now());
  }

  inspect(id: string) {
    return this.options.store.find(id);
  }
}
