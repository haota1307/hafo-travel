import { setTimeout as delay } from 'node:timers/promises';

import {
  type SagaDefinition,
  type SagaTransaction,
  SagaStartConflictError,
  SagaTransientError,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

describeSaga('grouped runs', (fixture) => {
  const effects: string[] = [];
  const parent: SagaDefinition<string> = {
    name: 'batch',
    version: 1,
    steps: [
      {
        name: 'finish',
        timeoutMs: 30_000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          effects.push(input);

          return input;
        },
      },
    ],
  };
  const child = { ...parent, name: 'item' };
  const options = { definitions: [parent, child] };

  function transaction<T>(start: (transaction: SagaTransaction) => Promise<T>) {
    return fixture.database.transaction(start);
  }

  function group(tx: SagaTransaction, groupKey: string, keys: string[]) {
    return {
      transaction: tx,
      idempotency: { subject: 'operator', key: groupKey },
      groupKey,
      childDefinition: child,
      children: keys.map((key) => ({ key, input: key })),
    };
  }

  beforeEach(() => {
    effects.length = 0;
  });

  it('keeps polling for other groups while a child holds its slot', async () => {
    let started!: () => void;
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      started = resolve;
    });
    const resume = new Promise<void>((resolve) => {
      release = resolve;
    });
    const item: SagaDefinition<string> = {
      ...child,
      steps: [
        {
          ...child.steps[0],
          async execute({ input }) {
            if (input === 'slow') {
              started();
              await resume;
            }

            return input;
          },
        },
      ],
    };
    const { saga } = await fixture.open({
      definitions: [parent, item],
      concurrency: 2,
      groupConcurrency: 1,
      worker: { pollIntervalMs: 25 },
    });
    const start = (key: string) =>
      transaction((tx) =>
        saga.startGroup(parent, key, {
          ...group(tx, key, [key]),
          childDefinition: item,
        }),
      );

    await start('slow');
    await blocked;

    try {
      const id = await start('fast');

      for (
        let i = 0;
        i < 20 && (await saga.inspect(id))?.status !== 'succeeded';
        i++
      ) {
        await delay(25);
      }

      expect(effects).toEqual(['fast']);
    } finally {
      release();
    }
  });

  it.each([
    { limits: {}, batch: 50, active: 10, perGroup: 5 },
    {
      limits: { batchSize: 12, concurrency: 3, groupConcurrency: 2 },
      batch: 12,
      active: 3,
      perGroup: 2,
    },
  ])(
    'limits work across groups to $active active and $perGroup per group',
    async ({ limits, batch, active, perGroup }) => {
      const running = new Map<string, number>();
      let total = 0;
      let peak = 0;
      let peakGroup = 0;
      let release!: () => void;
      const capacity = new Promise<void>((resolve) => {
        release = resolve;
      });
      const item: SagaDefinition<string> = {
        ...child,
        steps: [
          {
            ...child.steps[0],
            async execute({ input }) {
              const key = input[0];
              const count = (running.get(key) ?? 0) + 1;

              running.set(key, count);
              total++;
              peak = Math.max(peak, total);
              peakGroup = Math.max(peakGroup, count);

              if (total === active) {
                release();
              }

              await capacity;
              await delay(10);
              running.set(key, (running.get(key) ?? 1) - 1);
              total--;
              effects.push(input);

              return input;
            },
          },
        ],
      };
      const { saga, worker } = await fixture.open({
        definitions: [parent, item],
        now: () => 100,
        ...limits,
      });

      for (const groupKey of ['A', 'B']) {
        const keys = Array.from(
          { length: batch / 2 + 1 },
          (_, i) => groupKey + i,
        );

        await transaction((tx) =>
          saga.startGroup(parent, 'summary', {
            ...group(tx, groupKey, keys),
            childDefinition: item,
          }),
        );
      }

      const batchRun = worker.runDue();

      try {
        await Promise.race([capacity, delay(1500, undefined, { ref: false })]);
      } finally {
        release();
        await batchRun;
      }

      expect(effects).toHaveLength(batch);
      expect(peak).toBe(active);
      expect(peakGroup).toBe(perGroup);
      await worker.runDue();
      expect(new Set(effects.filter((key) => key !== 'summary')).size).toBe(
        batch + 2,
      );
    },
  );

  it('retries only the blocked safe step once and releases its original parent', async () => {
    const keys: string[] = [];
    const item: SagaDefinition<string> = {
      ...child,
      steps: [
        child.steps[0],
        {
          name: 'sync',
          timeoutMs: 1_000,
          retry: { safe: true, manual: true, maxAttempts: 1 },
          onUnknown: 'resend',
          async execute({ commandKey }) {
            keys.push(commandKey);

            if (keys.length === 1) {
              throw new SagaTransientError();
            }
          },
        },
      ],
    };
    const { saga, worker } = await fixture.open({
      definitions: [parent, item],
    });
    const id = await transaction((tx) =>
      saga.startGroup(parent, 'done', {
        ...group(tx, 'A', ['a']),
        childDefinition: item,
      }),
    );

    await worker.runDue();
    await worker.runDue();
    const [blocked] = await saga.children(id);
    expect(blocked.status).toBe('reconciling');
    expect(blocked.expiresAt).toBeUndefined();

    const request = {
      runId: blocked.id,
      revision: blocked.revision,
      step: 'sync',
      actor: 'operator',
      reason: 'Connection restored',
    };

    expect(await saga.retry({ ...request, step: 'finish' })).toBe(false);
    expect(await saga.retry({ ...request, reason: ' ' })).toBe(false);
    expect(
      (await Promise.all([saga.retry(request), saga.retry(request)])).sort(),
    ).toEqual([false, true]);
    await worker.runDue();
    await worker.runDue();
    expect(keys).toEqual([keys[0], keys[0]]);
    expect(effects).toEqual(['a', 'done']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      pendingChildren: 0,
    });
    expect(await saga.inspect(blocked.id)).toMatchObject({
      steps: [{ attempts: 1 }, { attempts: 2 }],
      interventions: [
        { action: 'retry', direction: 'execute', outcome: 'scheduled' },
      ],
    });
  });

  it('resumes a waiting parent only once after a verified child result', async () => {
    const item: SagaDefinition<string> = {
      ...child,
      steps: [
        {
          ...child.steps[0],
          async execute() {
            throw new Error('Response lost');
          },
        },
      ],
    };
    const definitions = [parent, item];
    const first = await fixture.open({ definitions });
    const other = await fixture.open({ definitions });
    const id = await transaction((tx) =>
      first.saga.startGroup(parent, 'done', {
        ...group(tx, 'A', ['a']),
        childDefinition: item,
      }),
    );

    await Promise.all([first.worker.runDue(), other.worker.runDue()]);
    const [run] = await first.saga.children(id);

    expect(run.status).toBe('reconciling');
    expect(await first.saga.inspect(id)).toMatchObject({
      status: 'waiting',
      pendingChildren: 1,
    });

    const decision = {
      runId: run.id,
      revision: run.revision,
      step: 'finish',
      actor: 'operator',
      reason: 'Verified receipt',
      direction: 'execute',
      outcome: 'succeeded',
      result: 'receipt',
    } as const;
    const received = await Promise.all([
      first.saga.confirm(decision),
      other.saga.confirm(decision),
    ]);

    expect(received.sort()).toEqual([false, true]);
    await Promise.all([first.worker.runDue(), other.worker.runDue()]);
    expect(effects).toEqual(['done']);
    expect(await first.saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      pendingChildren: 0,
    });
  });

  it('counts a takeover once and keeps results until the last retry and parent complete', async () => {
    let now = 0;
    let attempts = 0;
    const applied = new Set<string>();
    const item: SagaDefinition<string> = {
      ...child,
      retentionMs: 100,
      steps: [
        {
          ...child.steps[0],
          retry: { safe: true },
          onUnknown: 'resend',
          async execute({ input, commandKey }) {
            if (input === 'b' && !attempts++) {
              throw new SagaTransientError();
            }

            if (!applied.has(commandKey)) {
              applied.add(commandKey);
              effects.push(input);

              if (input === 'a') {
                now = 10_000;
                await second.worker.runDue();

                return 'stale';
              }
            }

            return input;
          },
        },
      ],
    };
    const batch = { ...parent, retentionMs: 100 };
    const definitions = [batch, item];
    const first = await fixture.open({
      definitions,
      leaseMs: 10_000,
      now: () => 0,
    });
    const second = await fixture.open({ definitions, now: () => now });
    const id = await transaction((tx) =>
      first.saga.startGroup(batch, 'done', {
        ...group(tx, 'batch', ['a', 'b']),
        childDefinition: item,
      }),
    );
    const [a] = await first.saga.children(id);

    await first.worker.runIfDue(a.id);
    expect(await first.saga.inspect(id)).toMatchObject({
      status: 'waiting',
      pendingChildren: 1,
      dueAt: null,
    });
    expect(await first.saga.children(id)).toMatchObject([
      { result: 'a', steps: [{ attempts: 2, deadlineAt: 30_000 }] },
      { dueAt: 11_000, steps: [{ attempts: 1, deadlineAt: 40_000 }] },
    ]);
    await fixture.close();

    const resumed = await fixture.open({
      definitions,
      now: () => now,
      concurrency: 1,
      groupConcurrency: 1,
    });

    now = 11_000;
    expect(await resumed.worker.cleanup()).toBe(0);
    await resumed.worker.runDue();
    expect(await resumed.saga.children(id)).toMatchObject([
      { result: 'a' },
      {
        parentId: id,
        childKey: 'b',
        result: 'b',
        steps: [
          {
            attempts: 2,
            deadlineAt: 40_000,
            history: [
              {
                direction: 'execute',
                status: 'running',
                attempt: 1,
                at: 10_000,
              },
              { status: 'pending', attempt: 1, error: 'transient', at: 10_000 },
              { status: 'running', attempt: 2, at: 11_000 },
              { status: 'succeeded', attempt: 2, at: 11_000 },
            ],
          },
        ],
      },
    ]);
    await resumed.worker.runDue();
    expect(effects).toEqual(['a', 'b', 'done']);
    expect(await resumed.saga.inspect(id)).toMatchObject({
      status: 'succeeded',
    });

    now += 100;
    expect(await resumed.worker.cleanup()).toBe(3);
    expect(await resumed.saga.children(id)).toEqual([]);
  });

  it('commits one immutable set of jobs and recovers its progress after restart', async () => {
    const { saga, worker } = await fixture.open(options);
    const start = (keys: string[]) =>
      transaction((tx) =>
        saga.startGroup(parent, 'batch', group(tx, 'A', keys)),
      );
    let discarded = '';

    await expect(
      transaction(async (tx) => {
        discarded = await saga.startGroup(
          parent,
          'batch',
          group(tx, 'A', ['x']),
        );
        await worker.runDue();
        expect(await saga.inspect(discarded)).toBeNull();

        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(await saga.children(discarded)).toEqual([]);

    const id = await start(['b', 'a']);

    expect(await start(['a', 'b'])).toBe(id);
    await expect(start(['c'])).rejects.toThrow(SagaStartConflictError);
    expect(await saga.inspect(id)).toMatchObject({
      groupKey: 'A',
      status: 'waiting',
      childCount: 2,
      pendingChildren: 2,
    });
    expect(await saga.children(id)).toMatchObject([
      { parentId: id, childKey: 'a', groupKey: 'A', status: 'pending' },
      { parentId: id, childKey: 'b', groupKey: 'A', status: 'pending' },
    ]);

    await worker.runDue();
    expect(effects.sort()).toEqual(['a', 'b']);
    await fixture.close();

    const resumed = await fixture.open(options);

    expect(await resumed.saga.inspect(id)).toMatchObject({
      pendingChildren: 0,
    });
    await resumed.worker.runDue();
    expect(await resumed.saga.inspect(id)).toMatchObject({
      status: 'succeeded',
    });
    expect(await resumed.saga.children(id)).toMatchObject([
      { result: 'a' },
      { result: 'b' },
    ]);
    expect(effects).toEqual(['a', 'b', 'batch']);
  });
});
