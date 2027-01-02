import { WAIT_FOR_SIGNAL, type SagaSequence } from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

type Booking = SagaSequence<
  { seat: string },
  [
    ['hold', { seat: string }],
    ['charge', { receipt: string }],
    ['confirm', boolean],
  ]
>;

function booking(commands: string[]): Booking {
  return {
    name: 'booking',
    version: 1,
    steps: [
      {
        name: 'hold',
        timeoutMs: 1_000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push(`hold ${input.seat}`);

          return { seat: input.seat };
        },
        compensate: {
          timeoutMs: 1_000,
          async execute({ result }) {
            commands.push(`release ${result.seat}`);
          },
        },
      },
      {
        name: 'charge',
        timeoutMs: 5_000,
        onUnknown: 'reconcile',
        async execute({ results }) {
          commands.push(`charge ${results.hold?.seat}`);

          return WAIT_FOR_SIGNAL;
        },
      },
      {
        name: 'confirm',
        timeoutMs: 1_000,
        onUnknown: 'reconcile',
        async execute({ results }) {
          commands.push(`confirm ${results.charge?.receipt}`);

          return true;
        },
      },
    ],
  };
}

describeSaga('waiting for a signal', (fixture) => {
  it('matches a compensation signal only to its own step and direction after restart', async () => {
    const definition = booking([]);
    definition.steps[0].compensate = {
      timeoutMs: 5000,
      execute: async () => WAIT_FOR_SIGNAL,
    };
    const options = { definitions: [definition], now: () => 100 };
    const { saga, worker } = await fixture.open(options);
    const runId = await saga.start(definition, { seat: 'A1' });
    await worker.runDue();
    await worker.runDue();
    await saga.signal({
      runId,
      step: 'charge',
      signalId: 'rejected',
      status: 'rejected',
    });
    await worker.runDue();
    await fixture.close();
    const reopened = await fixture.open(options);
    const result = {
      runId,
      step: 'hold',
      signalId: 'released',
      status: 'succeeded',
      result: undefined,
    } as const;
    expect(await reopened.saga.signal(result)).toBe(false);
    const signal = { ...result, direction: 'compensate' } as const;
    expect(await reopened.saga.signal({ ...signal, step: 'charge' })).toBe(
      false,
    );
    expect(await reopened.saga.signal(signal)).toBe(true);
    expect(await reopened.saga.signal(signal)).toBe(false);
    expect(await reopened.saga.inspect(runId)).toMatchObject({
      status: 'compensated',
    });
  });

  it('releases the worker to process another run before the deadline', async () => {
    let now = 100;
    const commands: string[] = [];
    const definition = booking(commands);
    const { saga, worker } = await fixture.open({
      definitions: [definition],
      now: () => now,
      leaseMs: 500,
    });
    const id = await saga.start(definition, { seat: 'A1' });

    await worker.runDue();
    now = 200;
    await worker.runDue();
    now = 1_000;
    await saga.start(definition, { seat: 'B2' });
    await worker.runDue();

    expect(commands).toEqual(['hold A1', 'charge A1', 'hold B2']);
    expect(await saga.inspect(id)).toMatchObject({
      id,
      status: 'waiting',
      dueAt: 5_200,
      steps: [
        { status: 'succeeded' },
        { name: 'charge', status: 'waiting', deadlineAt: 5_200, attempts: 1 },
        { status: 'pending' },
      ],
    });
  });

  it('resumes once with the signaled result after reopening the same repository', async () => {
    let now = 100;
    const commands: string[] = [];
    const definition = booking(commands);
    const options = { definitions: [definition], now: () => now };
    const first = await fixture.open(options);
    const runId = await first.saga.start(definition, { seat: 'A1' });

    await first.worker.runDue();
    await first.worker.runDue();
    await fixture.close();

    now = 5_099;
    const { saga, worker } = await fixture.open(options);
    await worker.runDue();
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'waiting',
      dueAt: 5_100,
    });

    const accepted = await saga.signal({
      runId,
      step: 'charge',
      signalId: 'payment-42',
      status: 'succeeded',
      result: { receipt: 'R42' },
    });

    expect(accepted).toBe(true);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'running',
      steps: [
        { status: 'succeeded' },
        {
          status: 'succeeded',
          signalId: 'payment-42',
          result: { receipt: 'R42' },
        },
        { status: 'pending' },
      ],
    });

    await worker.runDue();
    expect(commands).toEqual(['hold A1', 'charge A1', 'confirm R42']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      result: true,
    });
  });

  it('reconciles a wait that expires while stopped without resending or confirming', async () => {
    let now = 100;
    const commands: string[] = [];
    const definition = booking(commands);
    const options = { definitions: [definition], now: () => now };
    const first = await fixture.open(options);
    const runId = await first.saga.start(definition, { seat: 'A1' });

    await first.worker.runDue();
    await first.worker.runDue();
    await fixture.close();

    now = 5_100;
    const { saga, worker } = await fixture.open(options);
    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual(['hold A1', 'charge A1']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
      steps: [
        { status: 'succeeded' },
        { status: 'reconciling', deadlineAt: 5_100, attempts: 1 },
        { status: 'pending' },
      ],
    });
  });

  it('compensates the hold only on a confirmed rejection', async () => {
    const commands: string[] = [];
    const definition = booking(commands);
    const { saga, worker } = await fixture.open({
      definitions: [definition],
      now: () => 100,
    });
    const runId = await saga.start(definition, { seat: 'A1' });

    await worker.runDue();
    await worker.runDue();
    const accepted = await saga.signal({
      runId,
      step: 'charge',
      signalId: 'declined-42',
      status: 'rejected',
    });
    await worker.runDue();

    expect(accepted).toBe(true);
    expect(commands).toEqual(['hold A1', 'charge A1', 'release A1']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'compensated',
      steps: [
        { status: 'succeeded' },
        { status: 'failed', signalId: 'declined-42' },
        { status: 'pending' },
      ],
    });
  });
});
