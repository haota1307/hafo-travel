import {
  SagaRejectedError,
  SagaTransientError,
  type SagaDefinition,
  type SagaSequence,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

type Reservation = SagaSequence<
  string,
  [
    ['hold', { reference: string }],
    ['charge', { receipt: number }],
    ['confirm', void],
  ]
>;

function reservation(commands: string[], keys: string[]): Reservation {
  return {
    name: 'reservation',
    version: 1,
    steps: [
      {
        name: 'hold',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ input, commandKey }) {
          keys.push(commandKey);
          commands.push(`hold ${input}`);

          return { reference: 'hold-123' };
        },
        compensate: {
          timeoutMs: 1000,
          async execute({ commandKey, result }) {
            keys.push(commandKey);
            commands.push(`release ${result.reference}`);
          },
        },
      },
      {
        name: 'charge',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ commandKey }) {
          keys.push(commandKey);
          commands.push('charge');

          return { receipt: 42 };
        },
        compensate: {
          timeoutMs: 1000,
          async execute({ commandKey, result }) {
            keys.push(commandKey);
            commands.push(`refund ${result.receipt}`);
          },
        },
      },
      {
        name: 'confirm',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute() {
          commands.push('confirm');
          throw new SagaRejectedError('Declined');
        },
      },
    ],
  };
}

describeSaga('compensation', (fixture) => {
  it('reverses confirmed changes with distinct keys and resumes after the last saved compensation', async () => {
    const commands: string[] = [];
    const keys: string[] = [];
    const booking = reservation(commands, keys);
    const options = { definitions: [booking] };
    const first = await fixture.open(options);
    const id = await first.saga.start(booking, 'A1');

    await first.worker.runDue();
    await first.worker.runDue();
    await first.worker.runDue();
    await first.worker.runDue();

    expect(commands).toEqual(['hold A1', 'charge', 'confirm', 'refund 42']);
    expect(await first.saga.inspect(id)).toMatchObject({
      status: 'compensating',
      steps: [
        { status: 'succeeded', compensation: { status: 'pending' } },
        { status: 'succeeded', compensation: { status: 'succeeded' } },
        { status: 'failed' },
      ],
    });
    await fixture.close();

    const { saga, worker } = await fixture.open(options);

    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual([
      'hold A1',
      'charge',
      'confirm',
      'refund 42',
      'release hold-123',
    ]);
    expect(new Set(keys).size).toBe(4);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'compensated',
      dueAt: null,
      steps: [
        { compensation: { status: 'succeeded' } },
        { compensation: { status: 'succeeded' } },
        { status: 'failed' },
      ],
    });
  });

  it('ignores skipped, rejected and unstarted commands and steps without compensation', async () => {
    const commands: string[] = [];
    const [hold, charge, confirm] = reservation(commands, []).steps;
    const booking: SagaDefinition<string> = {
      name: 'reservation',
      version: 1,
      steps: [
        hold,
        { ...charge, when: () => false },
        {
          ...charge,
          name: 'inspect',
          compensate: undefined,
          async execute() {
            commands.push('inspect');
          },
        },
        { ...confirm, compensate: charge.compensate },
        { ...charge, name: 'notify' },
      ],
    };

    const { saga, worker } = await fixture.open({ definitions: [booking] });
    const id = await saga.start(booking, 'A1');

    for (let i = 0; i < 7; i++) {
      await worker.runDue();
    }

    expect(commands).toEqual([
      'hold A1',
      'inspect',
      'confirm',
      'release hold-123',
    ]);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'compensated',
      steps: [
        { status: 'succeeded', compensation: { status: 'succeeded' } },
        { status: 'skipped' },
        { status: 'succeeded' },
        { status: 'failed' },
        { status: 'pending' },
      ],
    });
  });

  it.each([
    [new SagaRejectedError('Refund declined'), 'compensation_failed', 'failed'],
    [new Error('Response lost'), 'reconciling', 'reconciling'],
  ])(
    'stops at the unresolved compensation on %s',
    async (error, status, outcome) => {
      const commands: string[] = [];
      const booking = reservation(commands, []);

      booking.steps[1].compensate = {
        timeoutMs: 1000,
        async execute({ result }) {
          commands.push(`refund ${result.receipt}`);
          throw error;
        },
      };

      const options = { definitions: [booking] };
      const first = await fixture.open(options);
      const id = await first.saga.start(booking, 'A1');

      await first.worker.runDue();
      await first.worker.runDue();
      await first.worker.runDue();
      await first.worker.runDue();
      await fixture.close();

      const { saga, worker } = await fixture.open(options);

      await worker.runDue();

      expect(commands).toEqual(['hold A1', 'charge', 'confirm', 'refund 42']);
      expect(await saga.inspect(id)).toMatchObject({
        status,
        dueAt: null,
        steps: [
          { status: 'succeeded' },
          {
            status: 'succeeded',
            compensation: { status: outcome, attempts: 1 },
          },
          { status: 'failed' },
        ],
      });
    },
  );

  it('holds the seat when the payment response is lost', async () => {
    const commands: string[] = [];
    const booking = reservation(commands, []);

    booking.steps[1].execute = async () => {
      commands.push('charge');
      throw new Error('Response lost');
    };

    const { saga, worker } = await fixture.open({ definitions: [booking] });
    const id = await saga.start(booking, 'A1');

    await worker.runDue();
    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual(['hold A1', 'charge']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'reconciling',
      dueAt: null,
    });
  });

  it('starts compensation only after exhausting safe payment retries', async () => {
    let now = 0;
    const commands: string[] = [];
    const booking = reservation(commands, []);
    const charge = booking.steps[1];

    charge.retry = { safe: true, maxAttempts: 2 };
    charge.timeoutMs = 3000;
    charge.execute = async () => {
      commands.push('charge');
      throw new SagaTransientError('Busy');
    };

    const { saga, worker } = await fixture.open({
      definitions: [booking],
      now: () => now,
    });
    const id = await saga.start(booking, 'A1');

    await worker.runDue();
    await worker.runDue();
    expect(await saga.inspect(id)).toMatchObject({
      status: 'running',
      dueAt: 1000,
    });

    now = 1000;
    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual([
      'hold A1',
      'charge',
      'charge',
      'release hold-123',
    ]);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'compensated',
      steps: [
        {
          compensation: { status: 'succeeded', attempts: 1, deadlineAt: 2000 },
        },
        { status: 'failed', attempts: 2 },
        { status: 'pending' },
      ],
    });
  });
});
