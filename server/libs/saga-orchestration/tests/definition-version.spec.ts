import { WAIT_FOR_SIGNAL, type SagaSequence } from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

type Booking = SagaSequence<
  string,
  [['charge', string], ['confirm' | 'issue-ticket', boolean]]
>;

function booking(version: 1 | 2, commands: string[]): Booking {
  const next = version === 1 ? 'confirm' : 'issue-ticket';

  return {
    name: 'booking',
    version,
    steps: [
      {
        name: 'charge',
        timeoutMs: version === 1 ? 5_000 : 10_000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push(`charge ${input}`);

          return WAIT_FOR_SIGNAL;
        },
      },
      {
        name: next,
        timeoutMs: 1_000,
        onUnknown: 'reconcile',
        async execute({ input, results }) {
          commands.push(`${next} ${input} ${results.charge}`);

          return true;
        },
      },
    ],
  };
}

describeSaga('definition versions', (fixture) => {
  it('keeps the original deadline and resumes each booking with its own next step', async () => {
    const commands: string[] = [];
    const v1 = booking(1, commands);
    const first = await fixture.open({ definitions: [v1], now: () => 100 });
    const oldId = await first.saga.start(v1, 'A1');

    await first.worker.runDue();
    expect(await first.saga.inspect(oldId)).toMatchObject({
      status: 'waiting',
      dueAt: 5_100,
    });
    await fixture.close();

    const v2 = booking(2, commands);
    const { saga, worker } = await fixture.open({
      definitions: [v2, booking(1, commands)],
      now: () => 2_000,
    });
    const newId = await saga.start(v2, 'B2');

    await worker.runDue();
    expect(await saga.inspect(oldId)).toMatchObject({
      version: 1,
      status: 'waiting',
      dueAt: 5_100,
      steps: [
        { name: 'charge', status: 'waiting', deadlineAt: 5_100 },
        { name: 'confirm', status: 'pending' },
      ],
    });
    expect(await saga.inspect(newId)).toMatchObject({
      version: 2,
      status: 'waiting',
      dueAt: 12_000,
    });

    await saga.signal({
      runId: oldId,
      step: 'charge',
      signalId: 'payment-1',
      status: 'succeeded',
      result: 'R1',
    });
    await worker.runDue();

    expect(commands).toEqual(['charge A1', 'charge B2', 'confirm A1 R1']);
    expect(await saga.inspect(oldId)).toMatchObject({
      version: 1,
      status: 'succeeded',
    });
    expect(await saga.inspect(newId)).toMatchObject({ status: 'waiting' });

    await saga.signal({
      runId: newId,
      step: 'charge',
      signalId: 'payment-2',
      status: 'succeeded',
      result: 'R2',
    });
    await worker.runDue();

    expect(commands).toEqual([
      'charge A1',
      'charge B2',
      'confirm A1 R1',
      'issue-ticket B2 R2',
    ]);
    expect(await saga.inspect(newId)).toMatchObject({
      version: 2,
      status: 'succeeded',
    });
  });

  it('lets an older worker process its own version while newer runs are queued', async () => {
    const commands: string[] = [];
    const v1 = booking(1, commands);
    const v2 = booking(2, commands);
    const newer = await fixture.open({ definitions: [v2, v1], now: () => 100 });

    const queued = await Promise.all(
      Array.from({ length: 50 }, (_, i) => newer.saga.start(v2, `B${i}`)),
    );

    const older = await fixture.open({ definitions: [v1], now: () => 200 });
    const id = await older.saga.start(v1, 'A1');
    await older.worker.runDue();

    expect(commands).toEqual(['charge A1']);
    expect(await older.saga.inspect(id)).toMatchObject({
      version: 1,
      status: 'waiting',
    });
    expect(await newer.saga.inspect(queued[0])).toMatchObject({
      version: 2,
      status: 'pending',
    });
  });
});
