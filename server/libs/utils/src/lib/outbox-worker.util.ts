import { randomUUID } from 'node:crypto';

import type { Logger } from '@nestjs/common';

export type OutboxLease = {
  leaseToken: string;
  leaseExpiresAt: Date;
};

export type OutboxEntry = OutboxLease & {
  id: string;
  attempts: number;
};

type OutboxError = {
  code: string | number;
  permanent?: boolean;
};

export type OutboxFailure = {
  attempt: number;
  code: string | number;
  reason: 'permanent' | 'exhausted' | 'retry';
  retryAt: Date | null;
};

type OutboxOptions<TEntry extends OutboxEntry, TResult> = {
  name: string;
  logger: Pick<Logger, 'error' | 'warn'>;
  prepare?: () => Promise<void>;
  claim: (now: Date, lease: OutboxLease) => Promise<TEntry | null>;
  deliver: (entry: TEntry) => Promise<TResult>;
  complete: (entry: TEntry, result: TResult, now: Date) => Promise<unknown>;
  fail: (entry: TEntry, failure: OutboxFailure, now: Date) => Promise<boolean>;
  classifyError: (error: unknown) => OutboxError;
  maxAttempts?: number;
  warnAtAttempt?: number;
  delayMs?: (attempt: number) => number;
};

const POLL_INTERVAL_MS = 1000;
const LEASE_MS = 30_000;
const BATCH_SIZE = 20;
const MAX_RETRY_DELAY_MS = 60_000;

export function retryDelay(attempt: number) {
  const ceiling = Math.min(1000 * 2 ** (attempt - 1), MAX_RETRY_DELAY_MS);

  return Math.floor(ceiling * (0.5 + Math.random() * 0.5));
}

export class OutboxWorker<TEntry extends OutboxEntry, TResult> {
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;
  private stopping = false;

  constructor(private readonly options: OutboxOptions<TEntry, TResult>) {}

  start() {
    if (this.timer || this.stopping) {
      return;
    }

    this.schedule();
  }

  async stop() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.pending?.catch(() => undefined);
  }

  runDue() {
    this.pending ??= this.processDue().finally(() => {
      this.pending = undefined;
    });

    return this.pending;
  }

  private schedule() {
    if (this.stopping) {
      return;
    }

    this.timer = setTimeout(() => {
      void this.runDue()
        .catch(() =>
          this.options.logger.error({
            outbox: this.options.name,
            message: 'Could not process outbox',
          }),
        )
        .finally(() => this.schedule());
    }, POLL_INTERVAL_MS).unref();
  }

  private async processDue() {
    const { claim, prepare } = this.options;

    if (prepare && !this.stopping) {
      await prepare();
    }

    for (let index = 0; index < BATCH_SIZE && !this.stopping; index++) {
      const now = new Date(Date.now());
      const entry = await claim(now, {
        leaseToken: randomUUID(),
        leaseExpiresAt: new Date(now.getTime() + LEASE_MS),
      });

      if (!entry) {
        return;
      }

      await this.process(entry);
    }
  }

  private async process(entry: TEntry) {
    let result: TResult;

    try {
      result = await this.options.deliver(entry);
    } catch (error) {
      await this.recordFailure(entry, error);

      return;
    }

    await this.options.complete(entry, result, new Date(Date.now()));
  }

  private async recordFailure(entry: TEntry, error: unknown) {
    const {
      name,
      logger,
      classifyError,
      fail,
      maxAttempts = Infinity,
      warnAtAttempt,
      delayMs = retryDelay,
    } = this.options;
    const attempt = entry.attempts + 1;
    const { code, permanent } = classifyError(error);
    const reason = permanent
      ? 'permanent'
      : attempt >= maxAttempts
        ? 'exhausted'
        : 'retry';
    const now = new Date(Date.now());
    const retryAt =
      reason === 'retry' ? new Date(now.getTime() + delayMs(attempt)) : null;
    const log = {
      outbox: name,
      entryId: entry.id,
      attempt,
      code,
      reason,
      retryAt,
    };
    logger.error({ ...log, message: 'Outbox delivery failed' });

    const recorded = await fail(entry, { attempt, code, reason, retryAt }, now);

    if (recorded && (attempt === warnAtAttempt || reason === 'exhausted')) {
      logger.warn({
        ...log,
        message: 'Outbox delivery reached the failure threshold',
      });
    }
  }
}
