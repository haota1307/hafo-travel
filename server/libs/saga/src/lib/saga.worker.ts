import {
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { processRun } from './saga-execution';
import type { SagaModuleOptions } from './saga.service';

export class SagaWorker implements OnModuleInit, OnModuleDestroy {
  private readonly shutdown = new AbortController();
  private nextCleanupAt = 0;
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;

  constructor(private readonly options: SagaModuleOptions) {}

  onModuleInit() {
    if (!this.options.worker) {
      return;
    }

    this.timer = setInterval(() => {
      if (!this.pending) {
        void this.runDue().catch(() =>
          Logger.error('Could not process due sagas', SagaWorker.name),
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
    return this.options.store.cleanup((this.options.now ?? Date.now)());
  }

  runDue() {
    this.pending ??= this.processDue().finally(() => {
      this.pending = undefined;
    });

    return this.pending;
  }

  private async processDue() {
    const { store, definitions, now = Date.now } = this.options;
    const runs = await store.due(now(), definitions);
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
