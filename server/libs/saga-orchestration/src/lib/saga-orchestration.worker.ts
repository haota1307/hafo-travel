import {
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import type { SagaInstance } from '@common/schemas/saga.schema';

import { processRun } from './saga-execution';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

export class SagaOrchestrationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly shutdown = new AbortController();
  private nextCleanupAt = 0;
  private timer?: NodeJS.Timeout;
  private pending?: Promise<SagaInstance[]>;
  private readonly queue: {
    run: SagaInstance;
    resolve: () => void;
    reject: (error: unknown) => void;
  }[] = [];
  private active = 0;
  private readonly scheduled = new Map<string, Promise<void>>();
  private readonly groups = new Map<string, number>();

  constructor(private readonly options: SagaOrchestrationModuleOptions) {
    const { batchSize, concurrency, groupConcurrency, worker } = options;

    for (const [name, limit] of Object.entries({
      batchSize,
      concurrency,
      groupConcurrency,
      maxRetryDelayMs: options.maxRetryDelayMs,
      pollIntervalMs: worker?.pollIntervalMs,
    })) {
      if (
        limit !== undefined &&
        (!Number.isInteger(limit) || limit < 1 || limit > 2_147_483_647)
      ) {
        throw new Error(`Invalid saga ${name}`);
      }
    }
  }

  onModuleInit() {
    if (!this.options.worker) {
      return;
    }

    this.timer = setInterval(() => {
      if (!this.pending) {
        void this.runDue().catch(() =>
          Logger.error(
            'Could not process due sagas',
            SagaOrchestrationWorker.name,
          ),
        );
      }
    }, this.options.worker.pollIntervalMs ?? 1000).unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    this.shutdown.abort();
    await this.pending?.catch(() => undefined);
    await Promise.allSettled(this.scheduled.values());
  }

  cleanup() {
    return this.options.repository.cleanup((this.options.now ?? Date.now)());
  }

  async runIfDue(id: string) {
    const { repository, now = Date.now } = this.options;
    const run = await repository.find(id);

    if (run && run.dueAt !== null && run.dueAt <= now()) {
      await this.schedule(run);
    }
  }

  async runDue() {
    this.pending ??= this.scan().finally(() => {
      this.pending = undefined;
    });

    const runs = await this.pending;
    const outcomes = await Promise.allSettled(
      runs.map((run) => this.schedule(run)),
    );
    const failure = outcomes.find((outcome) => outcome.status === 'rejected');

    if (failure) {
      throw failure.reason;
    }
  }

  private schedule(run: SagaInstance) {
    const existing = this.scheduled.get(run.id);

    if (existing) {
      return existing;
    }

    const work = new Promise<void>((resolve, reject) => {
      this.queue.push({ run, resolve, reject });
      this.dispatch();
    }).finally(() => {
      this.scheduled.delete(run.id);
    });

    this.scheduled.set(run.id, work);

    return work;
  }

  private dispatch() {
    const { concurrency = 10, groupConcurrency = 5 } = this.options;

    while (this.active < concurrency) {
      const index = this.queue.findIndex(
        ({ run }) =>
          !run.parentId ||
          !run.groupKey ||
          (this.groups.get(run.groupKey) ?? 0) < groupConcurrency,
      );

      if (index < 0) {
        return;
      }

      const [{ run, resolve, reject }] = this.queue.splice(index, 1);
      const group = run.parentId && run.groupKey;

      if (group) {
        this.groups.set(group, (this.groups.get(group) ?? 0) + 1);
      }

      this.active++;
      void processRun(run, {
        ...this.options,
        shutdown: this.shutdown.signal,
      })
        .then(resolve, reject)
        .finally(() => {
          this.active--;

          if (group) {
            const remaining = (this.groups.get(group) ?? 1) - 1;

            if (remaining) {
              this.groups.set(group, remaining);
            } else {
              this.groups.delete(group);
            }
          }

          this.dispatch();
        });
    }
  }

  private async scan() {
    const { repository, definitions, now = Date.now, batchSize } = this.options;
    const runs = await repository.due(now(), definitions, batchSize);
    const currentTime = now();

    if (
      this.options.worker &&
      currentTime >= this.nextCleanupAt &&
      !this.shutdown.signal.aborted
    ) {
      this.nextCleanupAt = currentTime + 60_000;
      await this.cleanup();
    }

    return runs;
  }
}
