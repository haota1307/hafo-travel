import { setTimeout as delay } from 'node:timers/promises';

import { type SagaDefinition } from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

const reserve: SagaDefinition<string, string> = {
  name: 'reservation',
  version: 1,
  steps: [
    {
      name: 'hold',
      timeoutMs: 1000,
      onUnknown: 'reconcile',
      async execute({ input }) {
        return input;
      },
    },
  ],
};

describeSaga('single-step saga', (fixture) => {
  it('runs the registered step and retains the result across restarts', async () => {
    const reservations: string[] = [];
    const reserve: SagaDefinition<{ seat: string }, { reference: string }> = {
      name: 'reservation',
      version: 2,
      steps: [
        {
          name: 'hold',
          timeoutMs: 1000,
          onUnknown: 'reconcile',
          async execute({ input }) {
            reservations.push(input.seat);

            return { reference: 'hold-123' };
          },
        },
      ],
    };
    const options = { definitions: [reserve] };
    const first = await fixture.open(options);
    const id = await first.saga.start(reserve, { seat: 'A1' });

    expect(reservations).toEqual([]);
    await first.worker.runDue();

    const completed = await first.saga.inspect(id);
    expect(completed).toMatchObject({
      id,
      name: 'reservation',
      version: 2,
      status: 'succeeded',
      steps: [{ name: 'hold', status: 'succeeded' }],
      result: { reference: 'hold-123' },
    });

    await fixture.close();
    const second = await fixture.open(options);

    await second.worker.runDue();
    expect(await second.saga.inspect(id)).toEqual(completed);
    expect(reservations).toEqual(['A1']);
  });

  it('rejects conflicting definitions for one name and version', async () => {
    await expect(
      fixture.open({ definitions: [reserve, { ...reserve }] }),
    ).rejects.toThrow(/duplicate saga definition/i);
  });

  it('polls only while the enabled module is running', async () => {
    const options = { definitions: [reserve] };
    const producer = await fixture.open(options);
    const first = await producer.saga.start(reserve, 'B1');

    await fixture.open({ ...options, worker: { pollIntervalMs: 10 } });

    for (let attempt = 0; attempt < 50; attempt++) {
      if ((await producer.saga.inspect(first))?.status === 'succeeded') {
        break;
      }

      await delay(20);
    }

    expect(await producer.saga.inspect(first)).toMatchObject({
      status: 'succeeded',
      result: 'B1',
    });
    await fixture.close();

    const reopened = await fixture.open(options);
    const second = await reopened.saga.start(reserve, 'B2');

    await delay(50);
    expect(await reopened.saga.inspect(second)).toMatchObject({
      status: 'pending',
    });
  });
});
