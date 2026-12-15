import { ok } from 'node:assert/strict';

import {
  SagaRejectedError,
  WAIT_FOR_SIGNAL,
  type SagaConfirmation,
  type SagaDefinition,
  type SagaStep,
} from '@common/saga-orchestration';
import { describeSaga } from './saga-fixture';

function booking(
  commands: string[],
  payment: Omit<SagaStep<string, string>, 'name'>,
): SagaDefinition<string, string> {
  return {
    name: 'booking',
    version: 1,
    steps: [
      {
        name: 'hold',
        timeoutMs: 1_000,
        onUnknown: 'reconcile',
        async execute({ input }) {
          commands.push('hold');

          return input;
        },
        compensate: {
          timeoutMs: 1_000,
          async execute({ result }) {
            commands.push(`release ${result}`);
          },
        },
      },
      { name: 'charge', ...payment },
      {
        name: 'confirm',
        timeoutMs: 1_000,
        onUnknown: 'reconcile',
        async execute({ results }) {
          commands.push('confirm');

          return String(results['charge']);
        },
      },
    ],
  };
}

describeSaga('reconciliation', (fixture) => {
  it.each(['succeeded', 'failed'] as const)(
    'resolves an uncertain refund independently of the original charge (%s)',
    async (outcome) => {
      const commands: string[] = [];
      const definition = booking(commands, {
        timeoutMs: 5_000,
        onUnknown: 'reconcile',
        async execute() {
          commands.push('charge');

          return 'R42';
        },
        compensate: {
          timeoutMs: 5_000,
          async execute({ result }) {
            commands.push(`refund ${result}`);
            throw new Error('Lost response');
          },
        },
      });
      definition.steps[2].execute = async () => {
        throw new SagaRejectedError();
      };
      const { saga, worker } = await fixture.open({
        definitions: [definition],
      });
      const runId = await saga.start(definition, 'A1');

      for (let index = 0; index < 4; index++) {
        await worker.runDue();
      }

      const run = await saga.inspect(runId);

      ok(run);
      expect(run.steps[1]).toMatchObject({
        status: 'succeeded',
        result: 'R42',
        compensation: {
          status: 'reconciling',
          attempts: 1,
          unknownReason: 'response_lost',
        },
      });
      const request: SagaConfirmation = {
        runId,
        step: 'charge',
        revision: run.revision,
        actor: 'alice',
        reason: 'Checked refund',
        direction: 'compensate',
        outcome,
      };

      expect(
        await saga.confirm({
          ...request,
          direction: 'execute',
          outcome: 'failed',
        }),
      ).toBe(false);
      expect(await saga.confirm(request)).toBe(true);
      await worker.runDue();

      expect(await saga.inspect(runId)).toMatchObject({
        status: outcome === 'failed' ? 'compensation_failed' : 'compensated',
        interventions: [
          { action: 'confirm', direction: 'compensate', outcome },
        ],
        steps: [
          { status: 'succeeded' },
          {
            status: 'succeeded',
            result: 'R42',
            compensation: { status: outcome },
          },
          { status: 'failed' },
        ],
      });
      expect(commands).toEqual(
        outcome === 'failed'
          ? ['hold', 'charge', 'refund R42']
          : ['hold', 'charge', 'refund R42', 'release A1'],
      );
    },
  );

  it.each(['succeeded', 'failed'] as const)(
    'accepts one verified payment decision after restart (%s)',
    async (outcome) => {
      const commands: string[] = [];
      const definition = booking(commands, {
        timeoutMs: 5_000,
        onUnknown: 'reconcile',
        async execute() {
          commands.push('charge');
          throw new Error('No response');
        },
      });
      const options = { definitions: [definition], now: () => 100 };
      const first = await fixture.open(options);
      const runId = await first.saga.start(definition, 'A1');

      await first.worker.runDue();
      await first.worker.runDue();
      await fixture.close();

      const { saga, worker } = await fixture.open(options);
      const other = await fixture.open(options);
      await worker.runDue();
      const run = await saga.inspect(runId);

      ok(run);
      expect(run).toMatchObject({ status: 'reconciling', dueAt: null });
      expect(commands).toEqual(['hold', 'charge']);

      const request: SagaConfirmation<string> = {
        runId,
        step: 'charge',
        revision: run.revision,
        actor: 'alice',
        reason: 'Checked statement',
        direction: 'execute',
        ...(outcome === 'succeeded' ? { outcome, result: 'R42' } : { outcome }),
      };

      expect(
        await saga.confirm({ ...request, revision: request.revision - 1 }),
      ).toBe(false);
      expect(await saga.confirm({ ...request, actor: ' ' })).toBe(false);
      expect(await saga.confirm({ ...request, reason: '' })).toBe(false);
      expect(await saga.confirm({ ...request, step: 'hold' })).toBe(false);

      const winners = await Promise.all([
        saga.confirm(request),
        other.saga.confirm({ ...request, actor: 'bob' }),
      ]);

      expect(winners.filter(Boolean)).toHaveLength(1);
      expect(await saga.confirm(request)).toBe(false);
      await worker.runDue();
      const resolved = await saga.inspect(runId);

      ok(resolved);
      expect(
        await saga.confirm({ ...request, revision: resolved.revision }),
      ).toBe(false);
      expect(resolved.interventions).toEqual([
        {
          action: 'confirm',
          direction: 'execute',
          step: 'charge',
          outcome,
          revision: request.revision,
          actor: winners[0] ? 'alice' : 'bob',
          reason: 'Checked statement',
          at: 100,
        },
      ]);

      if (outcome === 'succeeded') {
        expect(commands).toEqual(['hold', 'charge', 'confirm']);
        expect(resolved).toMatchObject({ status: 'succeeded', result: 'R42' });
      } else {
        expect(commands).toEqual(['hold', 'charge', 'release A1']);
        expect(resolved).toMatchObject({ status: 'compensated' });
      }
    },
  );

  it.each(['received', 'exhausted', 'expired', 'unsafe'] as const)(
    'resends only within the original safe window (%s)',
    async (scenario) => {
      const commands: string[] = [];
      const receipts = new Map<string, string>();
      let now = 0;
      const definition = booking(commands, {
        timeoutMs: 5_000,
        retry:
          scenario === 'unsafe' ? undefined : { safe: true, maxAttempts: 2 },
        onUnknown: 'resend',
        async execute({ commandKey }) {
          commands.push('charge');
          const receipt = receipts.get(commandKey);

          if (!receipt) {
            receipts.set(commandKey, 'R42');
            throw new Error('Response lost');
          }
          if (scenario === 'exhausted') {
            throw new Error('Response lost again');
          }

          return receipt;
        },
      });
      const options = { definitions: [definition], now: () => now };
      const first = await fixture.open(options);
      const runId = await first.saga.start(definition, 'A1');

      await first.worker.runDue();
      await first.worker.runDue();
      now = 999;
      await first.worker.runDue();
      expect(commands).toEqual(['hold', 'charge']);
      await fixture.close();

      const { saga, worker } = await fixture.open(options);
      now = scenario === 'expired' ? 5_000 : 1_000;
      await worker.runDue();
      now = 8_000;
      await worker.runDue();
      await worker.runDue();

      expect(receipts.size).toBe(1);

      if (scenario === 'received') {
        expect(commands).toEqual(['hold', 'charge', 'charge', 'confirm']);
        expect(await saga.inspect(runId)).toMatchObject({
          status: 'succeeded',
          result: 'R42',
        });
      } else {
        const attempts = scenario === 'exhausted' ? 2 : 1;
        expect(commands).toEqual(['hold', ...Array(attempts).fill('charge')]);
        expect(await saga.inspect(runId)).toMatchObject({
          status: 'reconciling',
          dueAt: null,
          steps: [
            { status: 'succeeded' },
            {
              status: 'reconciling',
              attempts,
              deadlineAt: 5_000,
              unknownReason: 'response_lost',
            },
            { status: 'pending' },
          ],
        });
      }
    },
  );

  it.each(['lost response', 'expired lease'] as const)(
    'looks up a payment after %s by its original key before continuing',
    async (scenario) => {
      let now = 0;
      const commands: string[] = [];
      const receipts = new Map<string, string>();
      const definition = booking(commands, {
        timeoutMs: 5_000,
        retry: { safe: true },
        async execute({ commandKey }) {
          commands.push('charge');
          receipts.set(commandKey, 'R42');

          if (scenario === 'expired lease') {
            now = 1_000;

            return 'late';
          }

          throw new Error('Response lost');
        },
        onUnknown: {
          async verify({ commandKey }) {
            commands.push('lookup');
            const receipt = receipts.get(commandKey);

            return receipt
              ? { status: 'succeeded', result: receipt }
              : { status: 'unknown' };
          },
        },
      });
      const options = {
        definitions: [definition],
        now: () => now,
        leaseMs: 1_000,
      };
      const { saga, worker } = await fixture.open(options);
      const other = await fixture.open(options);
      const runId = await saga.start(definition, 'A1');

      await worker.runDue();
      await Promise.all([worker.runDue(), other.worker.runDue()]);
      await Promise.all([worker.runDue(), other.worker.runDue()]);
      await worker.runDue();

      expect(commands).toEqual(['hold', 'charge', 'lookup', 'confirm']);
      expect(await saga.inspect(runId)).toMatchObject({
        status: 'succeeded',
        result: 'R42',
      });
    },
  );

  it.each(['failed', 'unknown', 'unavailable', 'timeout'] as const)(
    'verifies an expired wait once, compensating only on a confirmed failure (%s)',
    async (outcome) => {
      let now = 0;
      const commands: string[] = [];
      const definition = booking(commands, {
        timeoutMs: 5_000,
        async execute() {
          commands.push('charge');

          return WAIT_FOR_SIGNAL;
        },
        onUnknown: {
          async verify() {
            commands.push('lookup');

            if (outcome === 'unavailable') {
              throw new Error('Offline');
            }
            if (outcome === 'timeout') {
              return new Promise<never>(() => undefined);
            }

            return { status: outcome };
          },
        },
      });
      const options = {
        definitions: [definition],
        now: () => now,
        leaseMs: 200,
      };
      const first = await fixture.open(options);
      const runId = await first.saga.start(definition, 'A1');

      await first.worker.runDue();
      await first.worker.runDue();
      now = 5_000;
      await first.worker.runDue();
      await fixture.close();

      now = 50_000;
      const { saga, worker } = await fixture.open(options);
      await worker.runDue();
      await worker.runDue();

      if (outcome === 'failed') {
        expect(commands).toEqual(['hold', 'charge', 'lookup', 'release A1']);
        expect(await saga.inspect(runId)).toMatchObject({
          status: 'compensated',
        });
      } else {
        expect(commands).toEqual(['hold', 'charge', 'lookup']);
        expect(await saga.inspect(runId)).toMatchObject({
          status: 'reconciling',
          dueAt: null,
          steps: [
            { status: 'succeeded' },
            {
              name: 'charge',
              status: 'reconciling',
              attempts: 1,
              deadlineAt: 5_000,
              unknownReason: 'signal_timeout',
            },
            { status: 'pending' },
          ],
        });
      }
    },
  );
});
