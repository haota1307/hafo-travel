import {
  type SagaDefinition,
  WAIT_FOR_SIGNAL,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

describeSaga('Saga dashboard', (fixture) => {
  it('prioritises intervention, keeps waiting separate and filters before paging', async () => {
    let now = 100;
    const checkout: SagaDefinition<string> = {
      name: 'checkout',
      version: 1,
      steps: [
        {
          name: 'collect',
          references: (result) => (result === 'done' ? ['PAY-554'] : []),
          timeoutMs: 1000,
          onUnknown: 'reconcile',
          async execute({ input }) {
            if (input === 'lost') {
              throw new Error('private');
            }

            return input === 'wait' ? WAIT_FOR_SIGNAL : input;
          },
        },
      ],
    };
    const { saga, worker } = await fixture.open({
      definitions: [checkout],
      now: () => now,
    });
    const lost = await saga.start(checkout, 'lost', {
      references: ['BK-001', 'DX-2'],
    });

    await worker.runDue();
    now++;
    const waiting = await saga.start(checkout, 'wait', {
      references: ['BK-002', 'DX-2', 'PAY-3'],
    });

    await worker.runDue();
    now++;
    await saga.start(checkout, 'done');
    await worker.runDue();
    await saga.start(checkout, 'pending');

    const page = { page: 1, pageSize: 1 };
    const result = await saga.list(page);

    expect((await saga.list({ ...page, search: 'PAY-554' })).total).toBe(1);
    expect(result.total).toBe(4);
    expect(result.statistics).toEqual({
      intervention: 1,
      waiting: 1,
      processing: 1,
      completed: 1,
    });
    expect(result.items).toEqual([
      {
        id: lost,
        name: 'checkout',
        references: ['BK-001', 'DX-2'],
        step: 'collect',
        attempts: 1,
        status: 'intervention',
        startedAt: 100,
        updatedAt: 100,
      },
    ]);
    expect(
      (await saga.list({ ...page, page: 2, search: 'dx-2' })).items[0].id,
    ).toBe(waiting);

    for (const search of [waiting, 'BK-002', 'PAY-3', 'DX-2']) {
      const match = await saga.list({
        ...page,
        search,
        names: ['checkout'],
        statuses: ['waiting'],
        from: 101,
        to: 101,
      });

      expect(match.total).toBe(1);
      expect(match.items[0].id).toBe(waiting);
    }

    for (const filter of [
      { search: 'private' },
      { names: ['refund'] },
      { from: 103 },
      { to: 99 },
      { search: 'BK-001', statuses: ['waiting'] as const },
    ]) {
      expect(await saga.list({ ...page, ...filter })).toMatchObject({
        items: [],
        total: 0,
      });
    }
  });
});
