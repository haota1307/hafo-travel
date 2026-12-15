import { ok } from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

import {
  SagaRejectedError,
  WAIT_FOR_SIGNAL,
  type SagaDefinition,
  type SagaTransition,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

const payment: SagaDefinition<string, string> = {
  name: 'payment',
  version: 2,
  steps: [
    {
      name: 'charge',
      timeoutMs: 1_000,
      onUnknown: 'reconcile',
      async execute({ input }) {
        if (input === 'private-rejection' || input === 'release-failed') {
          throw new SagaRejectedError(input);
        }
        if (input === 'private-unknown') {
          throw new Error(input);
        }

        if (input === 'wait') {
          return WAIT_FOR_SIGNAL;
        }

        return 'private-receipt';
      },
    },
  ],
};

const booking: SagaDefinition<string> = {
  name: 'booking',
  version: 1,
  retentionMs: 300,
  steps: [
    {
      name: 'hold',
      timeoutMs: 1_000,
      onUnknown: 'reconcile',
      async execute({ input }) {
        return input;
      },
      compensate: {
        timeoutMs: 1_000,
        async execute({ input }) {
          if (input === 'release-failed') {
            throw new SagaRejectedError();
          }
        },
      },
    },
    payment.steps[0],
  ],
};

describeSaga('saga history', (fixture) => {
  it('logs committed progress without input, results, errors or operator details', async () => {
    const events: SagaTransition[] = [];
    const options = {
      definitions: [payment],
      now: () => 100,
      logger: { log: (event: SagaTransition) => events.push(event) },
    };
    const { saga, worker } = await fixture.open(options);
    const other = await fixture.open(options);
    const success = await saga.start(payment, 'private-input');
    const rejected = await saga.start(payment, 'private-rejection');
    const runId = await saga.start(payment, 'private-unknown');

    await Promise.all([worker.runDue(), other.worker.runDue()]);

    const run = await saga.inspect(runId);
    ok(run);
    expect(run).toMatchObject({
      version: 2,
      status: 'reconciling',
      steps: [
        {
          name: 'charge',
          attempts: 1,
          deadlineAt: 1_100,
          unknownReason: 'response_lost',
        },
      ],
    });

    const request = {
      runId,
      revision: run.revision,
      step: 'charge',
      actor: 'private-actor',
      reason: 'private-reason',
      direction: 'execute',
      outcome: 'succeeded',
      result: 'private-confirmation',
    } as const;

    await Promise.all([saga.confirm(request), other.saga.confirm(request)]);

    expect((await saga.inspect(runId))?.interventions).toMatchObject([
      { actor: request.actor, reason: request.reason, at: 100 },
    ]);
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          runId: success,
          step: 'charge',
          status: 'succeeded',
        }),
        expect.objectContaining({
          runId: rejected,
          step: 'charge',
          status: 'failed',
        }),
        expect.objectContaining({
          runId,
          step: 'charge',
          status: 'reconciling',
        }),
        expect.objectContaining({ runId, step: 'charge', status: 'succeeded' }),
      ]),
    );
    expect(events.filter((event) => event.status === 'succeeded')).toHaveLength(
      2,
    );
    expect(JSON.stringify(events)).not.toContain('private-');
  });

  it('keeps history, signal traces and the start key for 30 days after completion', async () => {
    let time = 100;
    const options = { definitions: [payment], now: () => time };
    const first = await fixture.open(options);
    const start = { idempotency: { subject: 'buyer', key: 'purchase' } };
    const runId = await first.saga.start(payment, 'seat', start);

    time += 5_000;
    await first.worker.runDue();
    await fixture.close();

    const { saga, worker } = await fixture.open(options);
    time += 30 * 86_400_000 - 1;
    await saga.signal({
      runId,
      step: 'charge',
      signalId: 'late',
      status: 'rejected',
    });

    expect(await worker.cleanup()).toBe(0);
    expect(await saga.inspect(runId)).toMatchObject({
      status: 'succeeded',
      signalTraces: [{ signalId: 'late' }],
    });
    expect(await saga.start(payment, 'seat', start)).toBe(runId);

    time++;
    expect(await worker.cleanup()).toBe(1);
    expect(await saga.inspect(runId)).toBeNull();
    expect(await saga.start(payment, 'seat', start)).not.toBe(runId);
  });

  it('uses the configured retention for failed and compensated runs', async () => {
    let time = 10;
    const declined = { ...payment, retentionMs: 500 };
    const { saga, worker } = await fixture.open({
      definitions: [declined, booking],
      now: () => time,
    });
    const first = await saga.start(declined, 'private-rejection');
    const second = await saga.start(booking, 'private-rejection');

    await worker.runDue();
    await worker.runDue();
    time += 100;
    await worker.runDue();

    expect((await saga.inspect(first))?.status).toBe('failed');
    expect((await saga.inspect(second))?.status).toBe('compensated');

    time += 299;
    expect(await worker.cleanup()).toBe(0);
    time++;
    expect(await worker.cleanup()).toBe(1);
    expect(await saga.inspect(second)).toBeNull();

    time += 100;
    expect(await worker.cleanup()).toBe(1);
    expect(await saga.inspect(first)).toBeNull();
  });

  it('bounds cleanup batches and polls for expired history when enabled', async () => {
    let time = 10;
    const options = { definitions: [payment], now: () => time };
    const { saga, worker } = await fixture.open(options);
    const ids = await Promise.all(
      Array.from({ length: 51 }, () => saga.start(payment, 'seat')),
    );

    await worker.runDue();
    await worker.runDue();
    time += 30 * 86_400_000;

    expect(await worker.cleanup()).toBe(50);
    const runs = await Promise.all(ids.map((id) => saga.inspect(id)));
    const remaining = runs.find((run) => run !== null);
    ok(remaining);

    await fixture.open({ ...options, worker: { pollIntervalMs: 10 } });

    for (let attempt = 0; attempt < 25; attempt++) {
      if (!(await saga.inspect(remaining.id))) {
        break;
      }

      await delay(20);
    }

    expect(await saga.inspect(remaining.id)).toBeNull();
  });

  it('retains unfinished runs and their start keys while processing or awaiting intervention', async () => {
    let time = 10;
    const { saga, worker } = await fixture.open({
      definitions: [payment, booking],
      now: () => time,
    });
    const start = (definition: SagaDefinition<string>, input: string) =>
      saga.start(definition, input, {
        idempotency: { subject: 'buyer', key: input },
      });
    const failed = await start(booking, 'release-failed');

    await worker.runDue();
    await worker.runDue();
    await worker.runDue();

    const pending = await start(booking, 'next');
    const waiting = await start(payment, 'wait');
    const unknown = await start(payment, 'private-unknown');
    await worker.runDue();

    const ids = [pending, waiting, unknown, failed];
    const inspect = () => Promise.all(ids.map((id) => saga.inspect(id)));
    const before = await inspect();
    expect(before.map((run) => run?.status)).toEqual([
      'running',
      'waiting',
      'reconciling',
      'compensation_failed',
    ]);

    time += 31 * 86_400_000;
    expect(await worker.cleanup()).toBe(0);
    expect(await inspect()).toEqual(before);
    expect(await start(booking, 'next')).toBe(pending);
    expect(await start(payment, 'wait')).toBe(waiting);
    expect(await start(payment, 'private-unknown')).toBe(unknown);
    expect(await start(booking, 'release-failed')).toBe(failed);
  });

  it('keeps committed work moving if the log destination fails', async () => {
    const { saga, worker } = await fixture.open({
      definitions: [payment],
      logger: {
        log() {
          throw new Error('Unavailable');
        },
      },
    });
    const runId = await saga.start(payment, 'seat');

    await worker.runDue();

    expect((await saga.inspect(runId))?.status).toBe('succeeded');
  });

  it('dispatches a claimed command without waiting for asynchronous logging', async () => {
    let finishLog!: () => void;
    const pending = new Promise<void>((resolve) => {
      finishLog = resolve;
    });
    const { saga, worker } = await fixture.open({
      definitions: [payment],
      logger: { log: () => pending },
    });
    const runId = await saga.start(payment, 'seat');

    try {
      await Promise.race([
        worker.runDue(),
        delay(500, undefined, { ref: false }),
      ]);

      expect((await saga.inspect(runId))?.status).toBe('succeeded');
    } finally {
      finishLog();
    }
  });
});
