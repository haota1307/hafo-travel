import type {
  SagaDefinition,
  SagaTransaction,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

describeSaga('idempotent start', (fixture) => {
  const reservations: string[] = [];
  const reserve: SagaDefinition<{ seat: string; quantity: number }, string> = {
    name: 'reservation',
    version: 1,
    steps: [
      {
        name: 'hold',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          reservations.push(input.seat);

          return input.seat;
        },
      },
    ],
  };
  const options = { definitions: [reserve] };
  const request = { idempotency: { subject: 'guest-1', key: 'request-1' } };
  const input = { seat: 'A1', quantity: 1 };

  beforeEach(() => {
    reservations.length = 0;
  });

  it('returns one run and performs one hold for concurrent requests', async () => {
    const first = await fixture.open(options);
    const second = await fixture.open(options);

    const [id, replay] = await Promise.all([
      first.saga.start(reserve, input, request),
      second.saga.start(reserve, input, request),
    ]);

    expect(replay).toBe(id);
    await first.worker.runDue();
    expect(reservations).toEqual(['A1']);
  });

  it('rejects changed input without modifying or repeating a completed hold', async () => {
    const { saga, worker } = await fixture.open(options);
    const id = await saga.start(reserve, input, request);
    await worker.runDue();
    const completed = await saga.inspect(id);

    await expect(
      saga.start(reserve, { ...input, quantity: 2 }, request),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });

    await worker.runDue();
    expect(await saga.inspect(id)).toEqual(completed);
    expect(reservations).toEqual(['A1']);
  });

  it('recovers the completed run after a lost response and restart regardless of field order', async () => {
    const first = await fixture.open(options);
    const id = await first.saga.start(reserve, input, request);
    await first.worker.runDue();
    await fixture.close();

    const second = await fixture.open(options);
    const replay = await second.saga.start(
      reserve,
      { quantity: 1, seat: 'A1' },
      request,
    );
    await second.worker.runDue();

    expect(replay).toBe(id);
    expect(await second.saga.inspect(replay)).toMatchObject({
      status: 'succeeded',
    });
    expect(reservations).toEqual(['A1']);
  });

  it('isolates keys by operation and subject and allows independent unkeyed starts', async () => {
    const extend = { ...reserve, name: 'extension' };
    const { saga, worker } = await fixture.open({
      definitions: [reserve, extend],
    });

    const ids = await Promise.all([
      saga.start(reserve, input, request),
      saga.start(extend, input, request),
      saga.start(reserve, input, {
        idempotency: { ...request.idempotency, subject: 'guest-2' },
      }),
      saga.start(reserve, input, {
        idempotency: { ...request.idempotency, key: 'request-2' },
      }),
      saga.start(reserve, input),
      saga.start(reserve, input),
    ]);

    expect(new Set(ids).size).toBe(6);
    await worker.runDue();
    expect(reservations).toHaveLength(6);
  });

  it('recovers an uncommitted run in the caller transaction and commits it once', async () => {
    const { saga, worker } = await fixture.open(options);

    const id = await fixture.database.transaction(
      async (transaction: SagaTransaction) => {
        const start = { ...request, transaction };
        const pending = await saga.start(reserve, input, start);

        expect(await saga.start(reserve, input, start)).toBe(pending);
        expect(await saga.inspect(pending)).toBeNull();

        return pending;
      },
    );

    expect(await saga.start(reserve, input, request)).toBe(id);
    await worker.runDue();
    expect(reservations).toEqual(['A1']);
  });

  it('releases the key when the caller rolls back', async () => {
    const { saga, worker } = await fixture.open(options);
    let cancelled = '';

    await expect(
      fixture.database.transaction(async (transaction: SagaTransaction) => {
        cancelled = await saga.start(reserve, input, {
          ...request,
          transaction,
        });

        throw new Error('Cancelled');
      }),
    ).rejects.toThrow('Cancelled');

    const id = await saga.start(reserve, { ...input, seat: 'A2' }, request);
    expect(id).not.toBe(cancelled);
    expect(await saga.inspect(cancelled)).toBeNull();
    await worker.runDue();
    expect(reservations).toEqual(['A2']);
  });
});
