export class KeyedWriteQueue {
  private readonly writes = new Map<string, Promise<void>>();

  async run<T>(key: string, write: () => Promise<T>) {
    const previous = this.writes.get(key) ?? Promise.resolve();
    const result = previous.then(write);
    const settled = result.then(
      () => undefined,
      () => undefined,
    );
    this.writes.set(key, settled);

    try {
      return await result;
    } finally {
      if (this.writes.get(key) === settled) {
        this.writes.delete(key);
      }
    }
  }
}
