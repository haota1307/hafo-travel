import { ok } from 'node:assert/strict';

import { SagaRejectedError } from '@common/saga-orchestration';
import { createRoundTrip } from './round-trip';
import { describeSaga } from './saga-fixture';

describeSaga('round trip', (fixture) => {
  async function startTrip({ loseResponse = false, failRelease = false } = {}) {
    const clock = { now: 0 };
    const charged = new Set<string>();
    const debits: number[] = [];
    const releaseRequests: string[] = [];
    const holds: string[] = [];
    const releases: string[] = [];
    const payments: string[] = [];

    const trip = createRoundTrip({
      async hold(seat) {
        holds.push(seat);

        return seat;
      },

      async release(reference) {
        releaseRequests.push(reference);

        if (failRelease && reference === 'A1') {
          failRelease = false;

          throw new SagaRejectedError('Release denied');
        }

        releases.push(reference);
      },

      async charge({ commandKey, amount }) {
        payments.push(commandKey);

        if (loseResponse) {
          if (!charged.has(commandKey)) {
            charged.add(commandKey);
            debits.push(amount);
          }

          throw new Error('Payment response lost');
        }
      },
    });

    const options = { definitions: [trip], now: () => clock.now };
    const { saga, worker } = await fixture.open(options);

    const runId = await saga.start(
      trip,
      { outbound: 'A1', inbound: 'B2', amount: 500 },
      { idempotency: { subject: 'customer-1', key: 'order-42' } },
    );

    await worker.runDue();
    await worker.runDue();
    await worker.runDue();

    return {
      saga,
      worker,
      runId,
      options,
      holds,
      releases,
      payments,
      clock,
      debits,
      releaseRequests,
    };
  }

  it('keeps both seats on successful payment after restarting while waiting', async () => {
    const { saga, runId, options, holds, releases, payments, clock } =
      await startTrip();
    const waiting = await saga.inspect(runId);

    expect(waiting?.status).toBe('waiting');

    await fixture.close();
    clock.now = 500;
    const reopened = await fixture.open(options);
    await reopened.worker.runDue();

    expect(await reopened.saga.inspect(runId)).toEqual(waiting);

    const accepted = await reopened.saga.signal({
      runId,
      step: 'charge',
      signalId: 'payment-42',
      status: 'succeeded',
      result: 'receipt-42',
    });

    expect(accepted).toBe(true);
    expect(await reopened.saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      result: 'receipt-42',
    });
    expect(holds).toEqual(['A1', 'B2']);
    expect(payments).toHaveLength(1);
    expect(releases).toEqual([]);
  });

  it('releases both seats in reverse order when payment is rejected', async () => {
    const { saga, worker, runId, releases } = await startTrip();

    const accepted = await saga.signal({
      runId,
      step: 'charge',
      signalId: 'payment-42',
      status: 'rejected',
    });

    expect(accepted).toBe(true);

    await worker.runDue();
    await worker.runDue();

    expect(releases).toEqual(['B2', 'A1']);
    expect((await saga.inspect(runId))?.status).toBe('compensated');
  });

  it('charges once and keeps both seats until the lost response is reconciled', async () => {
    const { saga, worker, runId, releases, payments, clock, debits } =
      await startTrip({ loseResponse: true });

    clock.now = 1000;
    await worker.runDue();

    const run = await saga.inspect(runId);
    ok(run);
    expect(run.status).toBe('reconciling');
    expect(payments).toHaveLength(2);
    expect(payments[1]).toBe(payments[0]);
    expect(debits).toEqual([500]);
    expect(releases).toEqual([]);

    const confirmed = await saga.confirm({
      runId,
      revision: run.revision,
      step: 'charge',
      actor: 'operator-7',
      reason: 'Matched receipt-42 on the statement',
      direction: 'execute',
      outcome: 'succeeded',
      result: 'receipt-42',
    });
    await worker.runDue();

    expect(confirmed).toBe(true);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      result: 'receipt-42',
    });
    expect(releases).toEqual([]);
    expect(debits).toEqual([500]);
  });

  it('retries only the failed release after the operator resolves the issue', async () => {
    const { saga, worker, runId, options, releases, releaseRequests } =
      await startTrip({ failRelease: true });

    await saga.signal({
      runId,
      step: 'charge',
      signalId: 'payment-42',
      status: 'rejected',
    });
    await worker.runDue();
    await worker.runDue();

    const run = await saga.inspect(runId);
    ok(run);
    expect(run.status).toBe('compensation_failed');
    expect(releases).toEqual(['B2']);

    await fixture.close();
    const reopened = await fixture.open(options);

    const accepted = await reopened.saga.retryCompensation({
      runId,
      revision: run.revision,
      step: 'outbound',
      actor: 'operator-7',
      reason: 'Carrier authorized release of A1',
    });
    await reopened.worker.runDue();

    expect(accepted).toBe(true);
    expect((await reopened.saga.inspect(runId))?.status).toBe('compensated');
    expect(releaseRequests).toEqual(['B2', 'A1', 'A1']);
    expect(releases).toEqual(['B2', 'A1']);
  });
});
