import { WAIT_FOR_SIGNAL, type SagaSequence } from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

type Payment = SagaSequence<
  string,
  [['charge', { receipt: string }], ['confirm', boolean]]
>;

function payment(commands: string[]): Payment {
  return {
    name: 'payment',
    version: 1,
    steps: [
      {
        name: 'charge',
        timeoutMs: 60_000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push(`charge ${input}`);

          return WAIT_FOR_SIGNAL;
        },
      },
      {
        name: 'confirm',
        timeoutMs: 60_000,
        onUnknown: 'reconcile',
        async execute({ results }) {
          commands.push(`confirm ${results.charge?.receipt}`);

          return true;
        },
      },
    ],
  };
}

function paid(runId: string) {
  return {
    runId,
    step: 'charge',
    signalId: 'payment-42',
    status: 'succeeded',
    result: { receipt: 'R42' },
  } as const;
}

describeSaga('signal delivery', (fixture) => {
  it('rejects signals if the worker loses its lease before sending the command', async () => {
    let now = 0;
    const commands: string[] = [];
    const definition = payment(commands);
    const { saga, worker } = await fixture.open({
      definitions: [definition],
      now: () => now,
      logger: {
        log() {
          now = 30_000;
        },
      },
    });
    const runId = await saga.start(definition, 'A1');

    await worker.runDue();
    const claimed = await saga.inspect(runId);

    expect(commands).toEqual([]);
    expect(claimed?.steps[0].status).toBe('running');
    expect(await saga.signal(paid(runId))).toBe(false);
    expect(await saga.signal({ ...paid(runId), signalToken: 'invalid' })).toBe(
      false,
    );
    expect(await saga.inspect(runId)).toEqual(claimed);
  });

  it('keeps an early signal when the worker stops before recording its wait', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    const options = { definitions: [definition], now: () => 100 };
    let deliver!: (accepted: Promise<boolean>) => void;
    const delivered = new Promise<boolean>((resolve) => {
      deliver = resolve;
    });

    definition.steps[0].execute = async ({ runId, input, signalToken }) => {
      commands.push(`charge ${input}`);
      deliver(first.saga.signal({ ...paid(runId), signalToken }));

      return new Promise<never>(() => undefined);
    };

    const first = await fixture.open(options);
    const runId = await first.saga.start(definition, 'A1');
    const batch = first.worker.runDue();
    const accepted = await delivered;

    await fixture.close();
    await batch;

    const { saga, worker } = await fixture.open(options);
    await worker.runDue();
    await worker.runDue();

    expect(accepted).toBe(true);
    expect(await saga.signal(paid(runId))).toBe(false);
    expect(commands).toEqual(['charge A1', 'confirm R42']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      steps: [
        { status: 'succeeded', attempts: 1, signalId: 'payment-42' },
        { status: 'succeeded', attempts: 1 },
      ],
    });
  });

  it('accepts a receipt once after a lost response and cancels the scheduled resend', async () => {
    let now = 0;
    const commands: string[] = [];
    const definition = payment(commands);
    const options = { definitions: [definition], now: () => now };
    const charge = definition.steps[0];

    charge.onUnknown = 'resend';
    charge.retry = { safe: true };
    charge.execute = async ({ input }) => {
      commands.push(`charge ${input}`);

      throw new Error('Lost response');
    };

    const first = await fixture.open(options);
    const runId = await first.saga.start(definition, 'A1');

    await first.worker.runDue();
    await fixture.close();

    now = 500;
    const { saga, worker } = await fixture.open(options);

    expect(await saga.signal(paid(runId))).toBe(true);
    expect(await saga.signal(paid(runId))).toBe(false);

    now = 1000;
    await worker.runDue();

    const run = await saga.inspect(runId);

    expect(commands).toEqual(['charge A1', 'confirm R42']);
    expect(run?.status).toBe('succeeded');
    expect(run?.signalTraces ?? []).toEqual([]);
  });

  it('accepts the original receipt while the same command is being resent', async () => {
    let now = 0;
    let originalToken: string | undefined;
    let accepted = false;
    const commands: string[] = [];
    const definition = payment(commands);
    const charge = definition.steps[0];

    charge.onUnknown = 'resend';
    charge.retry = { safe: true };
    charge.execute = async ({ runId, input, signalToken }) => {
      commands.push(`charge ${input}`);

      if (!originalToken) {
        originalToken = signalToken;

        throw new Error('Lost response');
      }

      accepted = await saga.signal({
        ...paid(runId),
        signalToken: originalToken,
      });

      return WAIT_FOR_SIGNAL;
    };

    const { saga, worker } = await fixture.open({
      definitions: [definition],
      now: () => now,
    });
    const id = await saga.start(definition, 'A1');

    await worker.runDue();
    now = 1000;
    await worker.runDue();
    await worker.runDue();

    expect(accepted).toBe(true);
    expect(commands).toEqual(['charge A1', 'charge A1', 'confirm R42']);
    expect((await saga.inspect(id))?.status).toBe('succeeded');
  });

  it('leaves a single durable trace for conflicting redeliveries during the next command', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    const options = { definitions: [definition], now: () => 100 };
    const { saga, worker } = await fixture.open(options);
    const other = await fixture.open(options);
    const runId = await saga.start(definition, 'A1');
    const signal = paid(runId);
    const conflicting = { ...signal, result: { receipt: 'wrong' } };
    let responses: boolean[] = [];

    definition.steps[1].execute = async ({ results }) => {
      commands.push(`confirm ${results.charge?.receipt}`);
      responses = await Promise.all([
        saga.signal(conflicting),
        other.saga.signal(conflicting),
      ]);

      return true;
    };

    await worker.runDue();
    expect(await saga.signal(signal)).toBe(true);
    await worker.runDue();
    await fixture.close();

    const resumed = await fixture.open(options);
    await resumed.worker.runDue();

    expect(responses).toEqual([false, false]);
    expect(commands).toEqual(['charge A1', 'confirm R42']);
    expect(await resumed.saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      steps: [
        { result: { receipt: 'R42' } },
        { status: 'succeeded', attempts: 1 },
      ],
      signalTraces: [
        {
          step: 'charge',
          signalId: 'payment-42',
          status: 'succeeded',
          reason: 'conflict',
          receivedAt: 100,
        },
      ],
    });
  });

  it('rejects an unknown run or step and never queues a result for an unsent command', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    const { saga, worker } = await fixture.open({ definitions: [definition] });
    const runId = await saga.start(definition, 'A1');
    const pending = await saga.inspect(runId);

    expect(await saga.signal(paid(runId))).toBe(false);
    expect(await saga.inspect(runId)).toEqual(pending);
    await worker.runDue();

    const waiting = await saga.inspect(runId);

    expect(await saga.signal(paid('unknown'))).toBe(false);
    expect(await saga.signal({ ...paid(runId), step: 'unknown' })).toBe(false);
    expect(await saga.signal({ ...paid(runId), step: 'confirm' })).toBe(false);

    await worker.runDue();
    expect(await saga.inspect(runId)).toEqual(waiting);
    expect(commands).toEqual(['charge A1']);
  });

  it('applies concurrent duplicates once and ignores redelivery with reordered fields', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    const options = { definitions: [definition], now: () => 100 };
    const first = await fixture.open(options);
    const second = await fixture.open(options);
    const runId = await first.saga.start(definition, 'A1');
    const signal = { ...paid(runId), result: { receipt: 'R42', amount: 42 } };

    await first.worker.runDue();
    const responses = await Promise.all([
      first.saga.signal(signal),
      second.saga.signal(signal),
      first.saga.signal(signal),
    ]);
    await Promise.all([first.worker.runDue(), second.worker.runDue()]);

    const completed = await first.saga.inspect(runId);
    const repeated = await second.saga.signal({
      ...signal,
      result: { amount: 42, receipt: 'R42' },
    });

    expect(responses.filter(Boolean)).toHaveLength(1);
    expect(repeated).toBe(false);
    expect(completed?.status).toBe('succeeded');
    expect(completed?.signalTraces ?? []).toEqual([]);
    expect(await second.saga.inspect(runId)).toEqual(completed);
    expect(commands).toEqual(['charge A1', 'confirm R42']);
  });

  it('traces late delivery at the deadline once without reopening reconciliation', async () => {
    let now = 100;
    const commands: string[] = [];
    const definition = payment(commands);
    const { saga, worker } = await fixture.open({
      definitions: [definition],
      now: () => now,
    });
    const runId = await saga.start(definition, 'A1');

    await worker.runDue();
    now = 60_100;
    expect(await saga.signal(paid(runId))).toBe(false);
    await worker.runDue();

    now++;
    expect(await saga.signal(paid(runId))).toBe(false);
    await worker.runDue();

    expect(commands).toEqual(['charge A1']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
      signalTraces: [
        { reason: 'late', signalId: 'payment-42', receivedAt: 60_100 },
      ],
    });
  });

  it('retains the winner and traces the conflicting outcome when two signals race', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    const options = { definitions: [definition], now: () => 100 };
    const { saga, worker } = await fixture.open(options);
    const other = await fixture.open(options);
    const runId = await saga.start(definition, 'A1');

    await worker.runDue();
    const [accepted, declined] = await Promise.all([
      saga.signal(paid(runId)),
      other.saga.signal({
        runId,
        step: 'charge',
        signalId: 'payment-42',
        status: 'rejected',
      }),
    ]);
    await worker.runDue();

    expect(accepted).toBe(!declined);
    expect(await saga.inspect(runId)).toMatchObject({
      status: accepted ? 'succeeded' : 'failed',
      signalTraces: [
        {
          reason: 'conflict',
          signalId: 'payment-42',
          status: accepted ? 'rejected' : 'succeeded',
        },
      ],
    });
    expect(commands).toEqual(
      accepted ? ['charge A1', 'confirm R42'] : ['charge A1'],
    );
  });

  it('keeps an early rejection final and traces a later success after retiring the definition', async () => {
    const commands: string[] = [];
    const definition = payment(commands);
    let accepted = false;

    definition.steps[0].execute = async ({ runId, input, signalToken }) => {
      commands.push(`charge ${input}`);
      accepted = await first.saga.signal({
        runId,
        signalToken,
        step: 'charge',
        signalId: 'payment-42',
        status: 'rejected',
      });

      return WAIT_FOR_SIGNAL;
    };

    const first = await fixture.open({ definitions: [definition] });
    const runId = await first.saga.start(definition, 'A1');

    await first.worker.runDue();
    await fixture.close();

    const { saga, worker } = await fixture.open({ definitions: [] });

    expect(accepted).toBe(true);
    expect(await saga.signal(paid(runId))).toBe(false);
    await worker.runDue();

    expect(commands).toEqual(['charge A1']);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'failed',
      dueAt: null,
      signalTraces: [{ reason: 'conflict', status: 'succeeded' }],
    });
  });
});
