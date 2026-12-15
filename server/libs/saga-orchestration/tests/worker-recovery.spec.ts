import { setTimeout as delay } from 'node:timers/promises';

import {
  type SagaDefinition,
  type SagaInstance,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

describeSaga('worker recovery', (fixture) => {
  it.each([0, 1.5, Infinity, 2 ** 31])(
    'rejects an invalid lease of %f ms',
    async (leaseMs) => {
      await expect(fixture.open({ definitions: [], leaseMs })).rejects.toThrow(
        /leaseMs/,
      );
    },
  );

  it('retains the new result when an old worker returns after a safe takeover', async () => {
    let now = 0;
    let claimed: SagaInstance | null = null;
    let completed: SagaInstance | null = null;
    const keys: string[] = [];
    const held = new Set<string>();
    const reserve: SagaDefinition<string, string> = {
      name: 'reservation',
      version: 1,
      steps: [
        {
          name: 'hold',
          timeoutMs: 90_000,
          retry: { safe: true },
          onUnknown: 'resend',
          async execute({ commandKey, runId }) {
            keys.push(commandKey);
            held.add(commandKey);

            if (keys.length === 1) {
              now = 39_999;
              await second.worker.runDue();
              claimed = await second.saga.inspect(runId);

              now = 40_000;
              await second.worker.runDue();
              completed = await second.saga.inspect(runId);

              return 'stale';
            }

            return 'new';
          },
        },
      ],
    };
    const first = await fixture.open({
      definitions: [reserve],
      now: () => 0,
      leaseMs: 40_000,
    });
    const second = await fixture.open({
      definitions: [reserve],
      now: () => now,
    });
    const id = await first.saga.start(reserve, 'A1');

    await first.worker.runDue();

    expect(claimed).toMatchObject({
      status: 'running',
      steps: [{ status: 'running', attempts: 1 }],
    });
    expect(completed).toMatchObject({
      status: 'succeeded',
      steps: [{ attempts: 2, deadlineAt: 90_000 }],
      result: 'new',
    });
    expect(await first.saga.inspect(id)).toEqual(completed);
    expect(keys).toHaveLength(2);
    expect(held.size).toBe(1);
  });

  it.each([
    ['explicit reconciliation', { safe: true }, 90_000, 'reconcile'],
    ['unsafe command', undefined, 90_000, 'resend'],
    ['exhausted attempts', { safe: true, maxAttempts: 1 }, 90_000, 'resend'],
    ['expired deadline', { safe: true }, 5_000, 'resend'],
  ] as const)(
    'discards a late response and reconciles after lease expiry with %s',
    async (_, retry, timeoutMs, onUnknown) => {
      let now = 0;
      const charges: string[] = [];
      const payment: SagaDefinition<string, string> = {
        name: 'payment',
        version: 1,
        steps: [
          {
            name: 'charge',
            timeoutMs,
            retry,
            onUnknown,
            async execute({ input }) {
              charges.push(input);
              now = Math.min(30_000, timeoutMs);

              return 'late';
            },
          },
        ],
      };
      const options = { definitions: [payment], now: () => now };
      const first = await fixture.open(options);
      const id = await first.saga.start(payment, 'A1');

      await first.worker.runDue();
      expect(await first.saga.inspect(id)).toMatchObject({
        status: 'running',
        steps: [{ status: 'running' }],
      });
      await fixture.close();

      const second = await fixture.open(options);
      await second.worker.runDue();
      await second.worker.runDue();

      expect(charges).toEqual(['A1']);
      expect(await second.saga.inspect(id)).toMatchObject({
        status: 'reconciling',
        dueAt: null,
        steps: [{ status: 'reconciling', attempts: 1 }],
      });
    },
  );

  it('discards a result when a blocked write outlasts the lease', async () => {
    const commands: string[] = [];
    let lock: Promise<void> | undefined;
    const payment: SagaDefinition<string, string> = {
      name: 'payment',
      version: 1,
      steps: [
        {
          name: 'charge',
          timeoutMs: 60_000,
          onUnknown: 'reconcile',
          async execute({ runId, input }) {
            commands.push(input);

            return new Promise<string>((resolve, reject) => {
              lock = fixture.withRunLock(runId, async () => {
                resolve('receipt');

                await delay(600);
              });

              lock.catch(reject);
            });
          },
        },
      ],
    };
    const { saga, worker } = await fixture.open({
      definitions: [payment],
      leaseMs: 500,
    });
    const id = await saga.start(payment, 'A1');

    await worker.runDue();
    await lock;

    expect(commands).toEqual(['A1']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'running',
      steps: [{ status: 'running' }],
    });

    await worker.runDue();

    expect((await saga.inspect(id))?.status).toBe('reconciling');
  });

  it('processes another run while a recipient does not respond', async () => {
    let now = 0;
    let release!: (result: string) => void;
    const blocked = new Promise<string>((resolve) => {
      release = resolve;
    });
    const reserve: SagaDefinition<string, string> = {
      name: 'reservation',
      version: 1,
      steps: [
        {
          name: 'hold',
          timeoutMs: 250,
          onUnknown: 'reconcile',
          async execute({ input }) {
            return input === 'A1' ? blocked : input;
          },
        },
      ],
    };
    const { worker, saga } = await fixture.open({
      definitions: [reserve],
      now: () => now,
    });
    const id = await saga.start(reserve, 'A1');
    const other = await saga.start(reserve, 'B2');
    const batch = worker.runDue();

    try {
      for (let attempt = 0; attempt < 20; attempt++) {
        if ((await saga.inspect(other))?.status === 'succeeded') {
          break;
        }

        await delay(10);
      }

      expect(await saga.inspect(other)).toMatchObject({ result: 'B2' });
      expect(await saga.inspect(id)).toMatchObject({ status: 'running' });

      await batch;
      now = 250;
      await worker.runDue();

      expect(await saga.inspect(id)).toMatchObject({ status: 'reconciling' });
    } finally {
      release('late');
      await batch;
    }
  });

  it('leaves an interrupted command for recovery when the module closes', async () => {
    let sent!: () => void;
    const started = new Promise<void>((resolve) => {
      sent = resolve;
    });
    const payment: SagaDefinition<string, string> = {
      name: 'payment',
      version: 1,
      steps: [
        {
          name: 'charge',
          timeoutMs: 60_000,
          onUnknown: 'reconcile',
          async execute() {
            sent();

            return new Promise<string>(() => undefined);
          },
        },
      ],
    };
    let now = 0;
    const options = { definitions: [payment], now: () => now };
    const first = await fixture.open(options);
    const id = await first.saga.start(payment, 'A1');
    const active = first.worker.runDue();
    await started;

    await fixture.close();
    await active;
    now = 30_000;
    const second = await fixture.open(options);
    await second.worker.runDue();

    expect(await second.saga.inspect(id)).toMatchObject({
      status: 'reconciling',
      steps: [{ status: 'reconciling', attempts: 1 }],
    });
  });

  it('resumes the remaining step after a competing claim, restart and skip', async () => {
    const commands: string[] = [];
    const reserve: SagaDefinition<string, string> = {
      name: 'reservation',
      version: 1,
      steps: [
        {
          name: 'hold',
          timeoutMs: 5_000,
          onUnknown: 'reconcile',
          async execute({ input }) {
            commands.push('hold');

            return input;
          },
        },
        {
          name: 'charge',
          timeoutMs: 5_000,
          onUnknown: 'reconcile',
          when: () => false,
          async execute() {
            commands.push('charge');

            return 'receipt';
          },
        },
        {
          name: 'confirm',
          timeoutMs: 5_000,
          onUnknown: 'reconcile',
          async execute({ results }) {
            commands.push('confirm');

            return `confirmed ${results['hold']}`;
          },
        },
      ],
    };
    const options = { definitions: [reserve] };
    const first = await fixture.open(options);
    const other = await fixture.open(options);
    const id = await first.saga.start(reserve, 'A1');

    await Promise.all([first.worker.runDue(), other.worker.runDue()]);
    expect(commands).toEqual(['hold']);
    await fixture.close();

    const resumed = await fixture.open(options);
    await resumed.worker.runDue();
    await fixture.close();

    const last = await fixture.open(options);
    await last.worker.runDue();

    expect(commands).toEqual(['hold', 'confirm']);
    expect(await last.saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      steps: [
        { status: 'succeeded' },
        { status: 'skipped' },
        { status: 'succeeded' },
      ],
      result: 'confirmed A1',
    });
  });
});
