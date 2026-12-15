import {
  SagaRejectedError,
  type SagaSequence,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

type Reservation = SagaSequence<
  { seat: string; amount: number },
  [
    ['hold', { reference: string }],
    ['charge', { receipt: number }],
    ['confirm', { confirmed: boolean }],
  ]
>;

function reservation(
  commands: string[],
  beforeHold?: () => Promise<void>,
): Reservation {
  return {
    name: 'reservation',
    version: 1,
    steps: [
      {
        name: 'hold',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push(`hold ${input.seat}`);
          await beforeHold?.();

          return { reference: 'hold-123' };
        },
      },
      {
        name: 'charge',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        when: ({ input, results }) => !!results.hold && input.amount > 0,
        async execute({ input, results }) {
          commands.push(`charge ${results.hold?.reference} ${input.amount}`);

          return { receipt: 42 };
        },
      },
      {
        name: 'confirm',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ results }) {
          commands.push(
            `confirm ${results.hold?.reference} ${results.charge?.receipt ?? 'free'}`,
          );

          return { confirmed: true };
        },
      },
    ],
  };
}

describeSaga('sequential steps', (fixture) => {
  it('passes confirmed results to later commands in declaration order', async () => {
    const commands: string[] = [];
    const booking = reservation(commands);
    const { worker, saga } = await fixture.open({ definitions: [booking] });
    const id = await saga.start(booking, { seat: 'A1', amount: 50 });

    await worker.runDue();
    expect(await saga.inspect(id)).toMatchObject({
      status: 'running',
      steps: [
        {
          name: 'hold',
          status: 'succeeded',
          result: { reference: 'hold-123' },
        },
        { name: 'charge', status: 'pending' },
        { name: 'confirm', status: 'pending' },
      ],
    });

    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual([
      'hold A1',
      'charge hold-123 50',
      'confirm hold-123 42',
    ]);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      steps: [
        { status: 'succeeded' },
        { status: 'succeeded', result: { receipt: 42 } },
        { status: 'succeeded' },
      ],
      result: { confirmed: true },
    });
  });

  it('skips payment for a free reservation and confirms with the original hold', async () => {
    const commands: string[] = [];
    const booking = reservation(commands);
    const { worker, saga } = await fixture.open({ definitions: [booking] });
    const id = await saga.start(booking, { seat: 'B2', amount: 0 });

    await worker.runDue();
    await worker.runDue();
    await worker.runDue();

    expect(commands).toEqual(['hold B2', 'confirm hold-123 free']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'succeeded',
      steps: [
        { status: 'succeeded' },
        { name: 'charge', status: 'skipped' },
        { status: 'succeeded' },
      ],
      result: { confirmed: true },
    });
  });

  it('blocks later commands while the hold is outstanding and stops on rejection', async () => {
    const commands: string[] = [];
    const booking = reservation(commands, async () => {
      await other.worker.runDue();
      expect(await saga.inspect(id)).toMatchObject({
        steps: [
          { status: 'running' },
          { status: 'pending' },
          { status: 'pending' },
        ],
      });

      throw new SagaRejectedError('Seat unavailable');
    });
    const options = { definitions: [booking] };
    const { worker, saga } = await fixture.open(options);
    const other = await fixture.open(options);
    const id = await saga.start(booking, { seat: 'C3', amount: 50 });

    await worker.runDue();
    await other.worker.runDue();

    expect(commands).toEqual(['hold C3']);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'failed',
      steps: [
        { name: 'hold', status: 'failed' },
        { status: 'pending' },
        { status: 'pending' },
      ],
    });
  });

  it('rejects duplicate step names that would share a result and command key', async () => {
    const booking = reservation([]);
    const hold = booking.steps[0];

    await expect(
      fixture.open({ definitions: [{ ...booking, steps: [hold, hold] }] }),
    ).rejects.toThrow(/duplicate saga step/i);
  });
});
