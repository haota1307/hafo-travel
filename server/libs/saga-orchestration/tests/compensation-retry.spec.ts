import { ok } from 'node:assert/strict';

import {
  SagaRejectedError,
  SagaTransientError,
  type SagaDefinition,
  type SagaStep,
  type SagaRetryPolicy,
  type SagaOrchestrationService,
  type SagaOrchestrationWorker,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

function reservation(
  { retry, timeoutMs }: { retry?: SagaRetryPolicy; timeoutMs: number } = {
    retry: { safe: true },
    timeoutMs: 5000,
  },
) {
  const effects: string[] = [];
  const refundKeys: string[] = [];
  let available = false;
  let chargeKey = '';

  function step(name: string, reverse: string): SagaStep<string, string> {
    return {
      name,
      timeoutMs: 1000,
      onUnknown: 'reconcile',
      async execute({ commandKey, input }) {
        if (name === 'charge') {
          chargeKey = commandKey;
        }

        effects.push(name);

        return input;
      },
      compensate: {
        timeoutMs,
        retry,
        async execute({ commandKey, result }) {
          if (reverse === 'refund') {
            refundKeys.push(commandKey);

            if (!available) {
              throw new SagaTransientError('Busy');
            }
          }

          effects.push(reverse + ' ' + result);
        },
      },
    };
  }

  const booking: SagaDefinition<string, string> = {
    name: 'reservation',
    version: 1,
    steps: [
      step('hold', 'release'),
      step('charge', 'refund'),
      step('issue', 'void'),
      {
        name: 'confirm',
        timeoutMs: 1000,
        onUnknown: 'reconcile',
        async execute() {
          throw new SagaRejectedError('Declined');
        },
      },
    ],
  };

  return {
    booking,
    effects,
    refundKeys,
    get chargeKey() {
      return chargeKey;
    },

    enableRefund() {
      available = true;
    },
  };
}

async function reachRefund(
  saga: SagaOrchestrationService,
  worker: SagaOrchestrationWorker,
  booking: SagaDefinition<string, string>,
) {
  const id = await saga.start(booking, 'A1');

  for (let i = 0; i < 6; i++) {
    await worker.runDue();
  }

  return id;
}

describeSaga('compensation retry', (fixture) => {
  it.each([
    { retry: undefined, timeoutMs: 5000, attempts: 1 },
    {
      retry: { safe: true as const, maxAttempts: 2 },
      timeoutMs: 5000,
      attempts: 2,
    },
    { retry: { safe: true as const }, timeoutMs: 3000, attempts: 2 },
  ])(
    'honors refund limits with $retry and $timeoutMs ms',
    async ({ retry, timeoutMs, attempts }) => {
      let now = 0;
      const { booking, refundKeys } = reservation({ retry, timeoutMs });
      const alerts: string[] = [];
      const { saga, worker } = await fixture.open({
        definitions: [booking],
        now: () => now,
        async onIntervention(run) {
          alerts.push(run.id);
        },
      });
      const id = await reachRefund(saga, worker, booking);

      expect(alerts).toEqual(attempts === 1 ? [id] : []);
      now = 1000;
      await worker.runDue();
      expect(alerts).toEqual([id]);
      const stopped = await saga.inspect(id);
      ok(stopped);
      expect(stopped.status).toBe('compensation_failed');
      expect(stopped.steps[1].compensation).toMatchObject({
        status: 'failed',
        attempts,
      });
      expect(refundKeys).toHaveLength(attempts);

      const request = {
        runId: id,
        step: 'charge',
        revision: stopped.revision,
        actor: 'operator',
        reason: 'Provider recovered',
      };

      expect(await saga.retryCompensation({ ...request, step: 'issue' })).toBe(
        false,
      );
      expect(await saga.retryCompensation({ ...request, actor: ' ' })).toBe(
        false,
      );
      expect(await saga.retryCompensation({ ...request, reason: '' })).toBe(
        false,
      );
      expect(await saga.inspect(id)).toEqual(stopped);
    },
  );

  it('accepts only one intervention per failure even if the next refund also fails', async () => {
    const recipient = reservation({ timeoutMs: 5000 });
    const { booking, refundKeys } = recipient;
    let now = 0;
    const options = { definitions: [booking], now: () => now };
    const { saga, worker } = await fixture.open(options);
    const other = await fixture.open(options);
    const id = await reachRefund(saga, worker, booking);

    const stopped = await saga.inspect(id);
    ok(stopped);

    const request = {
      runId: id,
      step: 'charge',
      revision: stopped.revision,
      actor: 'operator',
      reason: 'Retry authorized',
    };
    const outcomes = await Promise.all([
      saga.retryCompensation(request),
      other.saga.retryCompensation(request),
    ]);
    expect(outcomes.sort()).toEqual([false, true]);

    await worker.runDue();
    const failed = await saga.inspect(id);
    ok(failed);
    expect(failed.status).toBe('compensation_failed');
    expect(await saga.retryCompensation(request)).toBe(false);

    now = 100;
    recipient.enableRefund();
    const accepted = await saga.retryCompensation({
      ...request,
      revision: failed.revision,
      actor: 'supervisor',
      reason: 'Provider fixed',
    });

    expect(accepted).toBe(true);
    await worker.runDue();
    expect(refundKeys).toHaveLength(3);
    expect(new Set(refundKeys).size).toBe(1);
    expect((await saga.inspect(id))?.interventions).toMatchObject([
      { actor: 'operator', reason: 'Retry authorized', at: 0 },
      { actor: 'supervisor', reason: 'Provider fixed', at: 100 },
    ]);
  });

  it('stops after three attempts across restarts and resumes only the failed refund and remaining release', async () => {
    let now = 0;
    const recipient = reservation();
    const { booking, refundKeys, effects } = recipient;
    const options = { definitions: [booking], now: () => now };
    const first = await fixture.open(options);
    const id = await reachRefund(first.saga, first.worker, booking);

    expect((await first.saga.inspect(id))?.dueAt).toBe(1000);

    now = 1000;
    await first.worker.runDue();
    expect((await first.saga.inspect(id))?.dueAt).toBe(3000);

    now = 3000;
    await first.worker.runDue();
    await fixture.close();

    now = 6000;
    recipient.enableRefund();
    const { saga, worker } = await fixture.open(options);
    await worker.runDue();

    const stopped = await saga.inspect(id);
    ok(stopped);
    expect(stopped).toMatchObject({
      status: 'compensation_failed',
      dueAt: null,
    });
    expect(stopped.steps[1]).toMatchObject({
      name: 'charge',
      compensation: { status: 'failed', attempts: 3, deadlineAt: 5000 },
    });
    expect(refundKeys).toHaveLength(3);
    expect(refundKeys[0]).not.toBe(recipient.chargeKey);

    const request = {
      runId: id,
      step: 'charge',
      revision: stopped.revision,
      actor: 'operator',
      reason: 'Provider recovered',
    };

    expect(await saga.retryCompensation(request)).toBe(true);
    await worker.runDue();
    await worker.runDue();

    expect(await saga.retryCompensation(request)).toBe(false);
    await worker.runDue();
    expect(refundKeys).toHaveLength(4);
    expect(new Set(refundKeys).size).toBe(1);
    expect(effects).toEqual([
      'hold',
      'charge',
      'issue',
      'void A1',
      'refund A1',
      'release A1',
    ]);
    expect(await saga.inspect(id)).toMatchObject({
      status: 'compensated',
      interventions: [
        {
          step: 'charge',
          revision: stopped.revision,
          actor: 'operator',
          reason: 'Provider recovered',
          at: 6000,
          action: 'retryCompensation',
          direction: 'compensate',
        },
      ],
    });
  });
});
