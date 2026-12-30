import {
  type SagaDefinition,
  type SagaStep,
  type SagaRetryPolicy,
  SagaRejectedError,
  SagaTransientError,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

function reservation(
  step: Omit<SagaStep<string, string>, 'name' | 'onUnknown'>,
): SagaDefinition<string, string> {
  return {
    name: 'reservation',
    version: 1,
    steps: [{ name: 'hold', onUnknown: 'reconcile', ...step }],
  };
}

describeSaga('safe retries', (fixture) => {
  it('caps retry delays without extending the step deadline', async () => {
    let now = 0;
    const reserve = reservation({
      timeoutMs: 3_000,
      retry: { safe: true, maxAttempts: 4 },
      async execute() {
        throw new SagaTransientError('Busy');
      },
    });
    const { saga, worker } = await fixture.open({
      definitions: [reserve],
      now: () => now,
      maxRetryDelayMs: 1_500,
    });
    const id = await saga.start(reserve, 'A1');

    await worker.runDue();
    expect(await saga.inspect(id)).toMatchObject({ dueAt: 1_000 });

    now = 1_000;
    await worker.runDue();
    expect(await saga.inspect(id)).toMatchObject({
      dueAt: 2_500,
      steps: [{ attempts: 2, deadlineAt: 3_000 }],
    });
  });

  it('commits the intervention and its durable request together after retries stop', async () => {
    let now = 0;
    let available = false;
    const alerts: string[] = [];
    const reserve = reservation({
      timeoutMs: 10_000,
      async execute() {
        throw new Error('Lost response');
      },
    });
    const { saga, worker } = await fixture.open({
      definitions: [reserve],
      now: () => now,
      async onIntervention(run, transaction) {
        if (!available) {
          throw new Error('Outbox unavailable');
        }

        expect(
          'dataSource' in transaction
            ? transaction.queryRunner?.isTransactionActive
            : transaction.inTransaction(),
        ).toBe(true);
        alerts.push(run.id);
      },
    });
    const id = await saga.start(reserve, 'A1');

    await expect(worker.runDue()).rejects.toThrow('Outbox unavailable');
    expect(await saga.inspect(id)).toMatchObject({ status: 'running' });

    available = true;
    now = 30_001;
    await worker.runDue();
    await worker.runDue();

    expect(await saga.inspect(id)).toMatchObject({ status: 'reconciling' });
    expect(alerts).toEqual([id]);
  });

  it.each([
    [0, 1_000],
    [1.5, 1_000],
    [2, Infinity],
  ])(
    'rejects invalid limits of %i attempts in %i ms',
    async (maxAttempts, timeoutMs) => {
      const reserve = reservation({
        timeoutMs,
        retry: { safe: true, maxAttempts },
        async execute({ input }) {
          return input;
        },
      });

      await expect(fixture.open({ definitions: [reserve] })).rejects.toThrow(
        /hold/,
      );
    },
  );

  it('keeps the schedule, attempt count and command key across restarts', async () => {
    let now = 100;
    const keys: string[] = [];
    const reserve = reservation({
      timeoutMs: 10_000,
      retry: { safe: true },
      async execute({ commandKey, input }) {
        keys.push(commandKey);

        if (keys.length < 3) {
          throw new SagaTransientError('Busy');
        }

        return input;
      },
    });
    const options = { definitions: [reserve], now: () => now };
    const first = await fixture.open(options);
    const id = await first.saga.start(reserve, 'A1');

    await first.worker.runDue();
    expect(await first.saga.inspect(id)).toMatchObject({
      dueAt: 1_100,
      steps: [{ attempts: 1, deadlineAt: 10_100 }],
    });
    await fixture.close();

    const { saga, worker } = await fixture.open(options);
    now = 1_099;
    await worker.runDue();
    expect(keys).toHaveLength(1);

    now = 1_100;
    await worker.runDue();
    expect(await saga.inspect(id)).toMatchObject({
      dueAt: 3_100,
      steps: [{ attempts: 2, deadlineAt: 10_100 }],
    });

    now = 3_100;
    await worker.runDue();
    now = 9_000;
    await worker.runDue();
    expect(keys).toEqual([keys[0], keys[0], keys[0]]);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      steps: [{ attempts: 3, deadlineAt: 10_100 }],
      result: 'A1',
    });

    await saga.start(reserve, 'A1');
    await worker.runDue();
    expect(keys).toHaveLength(4);
    expect(keys[3]).not.toEqual(keys[0]);
  });

  it.each([
    ['default limit', { safe: true }, 30_000, 3],
    ['custom limit', { safe: true, maxAttempts: 2 }, 30_000, 2],
    ['no opt-in', undefined, 30_000, 1],
    ['deadline before next retry', { safe: true }, 900, 1],
    ['deadline at next retry', { safe: true }, 3_000, 2],
  ] as const)(
    'stops after confirmed transient failures with %s',
    async (
      _reason,
      retry: SagaRetryPolicy | undefined,
      timeoutMs,
      expected,
    ) => {
      let now = 0;
      const receivedAt: number[] = [];
      const reserve = reservation({
        timeoutMs,
        retry,
        async execute() {
          receivedAt.push(now);
          throw new SagaTransientError('Busy');
        },
      });
      const { saga, worker } = await fixture.open({
        definitions: [reserve],
        now: () => now,
      });
      const id = await saga.start(reserve, 'A1');

      for (now of [0, 1_000, 3_000, 7_000]) {
        await worker.runDue();
      }

      expect(receivedAt).toEqual([0, 1_000, 3_000].slice(0, expected));
      expect(await saga.inspect(id)).toMatchObject({
        status: 'failed',
        dueAt: null,
        steps: [{ status: 'failed', attempts: expected }],
      });
    },
  );

  it('does not dispatch a scheduled retry after downtime past the original deadline', async () => {
    let now = 0;
    const keys: string[] = [];
    const reserve = reservation({
      timeoutMs: 2_000,
      retry: { safe: true },
      async execute({ commandKey }) {
        keys.push(commandKey);
        throw new SagaTransientError('Busy');
      },
    });
    const options = { definitions: [reserve], now: () => now };
    const first = await fixture.open(options);
    const id = await first.saga.start(reserve, 'A1');

    await first.worker.runDue();
    expect(await first.saga.inspect(id)).toMatchObject({ dueAt: 1_000 });
    await fixture.close();

    now = 2_001;
    const { saga, worker } = await fixture.open(options);
    await worker.runDue();
    expect(keys).toHaveLength(1);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'failed',
      dueAt: null,
      steps: [{ attempts: 1, deadlineAt: 2_000 }],
    });
  });

  it('stops a safe command immediately on permanent rejection', async () => {
    let now = 0;
    const keys: string[] = [];
    const reserve = reservation({
      timeoutMs: 10_000,
      retry: { safe: true },
      async execute({ commandKey }) {
        keys.push(commandKey);
        throw new SagaRejectedError('Sold out');
      },
    });
    const { saga, worker } = await fixture.open({
      definitions: [reserve],
      now: () => now,
    });
    const id = await saga.start(reserve, 'A1');

    await worker.runDue();
    now = 3_000;
    await worker.runDue();
    expect(keys).toHaveLength(1);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'failed',
      dueAt: null,
      steps: [{ status: 'failed', attempts: 1 }],
    });
  });

  it('preserves an unknown outcome when the recipient loses its response', async () => {
    let now = 0;
    const held: string[] = [];
    const reserve = reservation({
      timeoutMs: 10_000,
      retry: { safe: true },
      async execute({ input }) {
        held.push(input);
        throw new Error('Lost response');
      },
    });
    const { saga, worker } = await fixture.open({
      definitions: [reserve],
      now: () => now,
    });
    const id = await saga.start(reserve, 'A1');

    await worker.runDue();
    now = 3_000;
    await worker.runDue();
    expect(held).toEqual(['A1']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
      steps: [{ status: 'reconciling', attempts: 1 }],
    });
  });
});
