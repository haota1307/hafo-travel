import {
  WAIT_FOR_SIGNAL,
  type SagaDefinition,
  type SagaStep,
} from '@common/saga-orchestration';

interface Trip {
  outbound: string;
  inbound: string;
  amount: number;
}

interface TripClient {
  hold(seat: string, commandKey: string): Promise<string>;

  release(reference: string, commandKey: string): Promise<void>;

  charge(request: {
    runId: string;
    commandKey: string;
    signalToken: string;
    amount: number;
  }): Promise<void>;
}

export function createRoundTrip(
  client: TripClient,
): SagaDefinition<Trip, string> {
  function hold(name: 'outbound' | 'inbound'): SagaStep<Trip, string> {
    return {
      name,
      timeoutMs: 10_000,
      onUnknown: 'reconcile',
      execute({ input, commandKey }) {
        return client.hold(input[name], commandKey);
      },
      compensate: {
        timeoutMs: 10_000,
        execute({ result, commandKey }) {
          return client.release(result, commandKey);
        },
      },
    };
  }

  return {
    name: 'round-trip',
    version: 1,
    steps: [
      hold('outbound'),
      hold('inbound'),
      {
        name: 'charge',
        timeoutMs: 60_000,
        onUnknown: 'resend',
        retry: { safe: true, maxAttempts: 2 },
        async execute({ runId, commandKey, signalToken, input }) {
          await client.charge({
            runId,
            commandKey,
            signalToken,
            amount: input.amount,
          });

          return WAIT_FOR_SIGNAL;
        },
      },
    ],
  };
}
