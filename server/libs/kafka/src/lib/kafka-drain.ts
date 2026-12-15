export class KafkaDrain {
  private readonly controller = new AbortController();
  private readonly pending = new Set<Promise<void>>();
  private stopping = false;

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get accepting(): boolean {
    return !this.stopping;
  }

  track(work: () => Promise<void>): Promise<void> {
    if (this.stopping) {
      return Promise.resolve();
    }

    const operation = this.waitFor(work()).then(() => undefined);
    this.pending.add(operation);

    return operation.finally(() => this.pending.delete(operation));
  }

  async waitFor<T>(work: Promise<T>): Promise<T | undefined> {
    if (this.signal.aborted) {
      return undefined;
    }

    let cancel!: () => void;
    const aborted = new Promise<undefined>((resolve) => {
      cancel = () => resolve(undefined);
      this.signal.addEventListener('abort', cancel, { once: true });
    });

    try {
      return await Promise.race([work, aborted]);
    } finally {
      this.signal.removeEventListener('abort', cancel);
    }
  }

  abort(): void {
    this.controller.abort();
  }

  async stop(timeoutMs: number): Promise<void> {
    this.stopping = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        this.abort();
        resolve();
      }, timeoutMs);
    });

    try {
      await Promise.race([Promise.allSettled([...this.pending]), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
