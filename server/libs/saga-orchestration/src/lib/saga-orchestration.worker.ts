import {
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { processRun } from './saga-execution';
import type { SagaOrchestrationModuleOptions } from './saga-orchestration.service';

export class SagaOrchestrationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly shutdown = new AbortController();
  private nextCleanupAt = 0;
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;

  constructor(private readonly options: SagaOrchestrationModuleOptions) {}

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
    }, this.options.worker.pollIntervalMs).unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    this.shutdown.abort();
    await this.pending?.catch(() => undefined);
  }

  cleanup() {
    return this.options.repository.cleanup((this.options.now ?? Date.now)());
  }

  runDue() {
    this.pending ??= this.processDue().finally(() => {
      this.pending = undefined;
    });

    return this.pending;
  }

  private async processDue() {
    const { repository, definitions, now = Date.now } = this.options;
    const runs = await repository.due(now(), definitions);
    const outcomes = await Promise.allSettled(
      runs.map((run) =>
        processRun(run, { ...this.options, shutdown: this.shutdown.signal }),
      ),
    );
    const failure = outcomes.find((outcome) => outcome.status === 'rejected');

    const currentTime = now();

    if (
      this.options.worker &&
      currentTime >= this.nextCleanupAt &&
      !this.shutdown.signal.aborted
    ) {
      this.nextCleanupAt = currentTime + 60_000;
      await this.cleanup();
    }

    if (failure) {
      throw failure.reason;
    }
  }
}
