export const WAIT_FOR_SIGNAL = Symbol('wait-for-signal');

export type SagaSignal<Result = unknown> = {
  runId: string;
  step: string;
  signalId: string;
  signalToken?: string;
} & ({ status: 'succeeded'; result: Result } | { status: 'rejected' });

export interface SagaRetryPolicy {
  safe: true;
  maxAttempts?: number;
}

export interface SagaContext<Input, Results = Record<string, unknown>> {
  input: Input;
  runId: string;
  commandKey: string;
  results: Readonly<Results>;
}

export interface SagaCommandPolicy {
  timeoutMs: number;
  retry?: SagaRetryPolicy;
}

export type SagaVerification<Result> =
  { status: 'unknown' | 'failed' } | { status: 'succeeded'; result: Result };

export type SagaUnknownPolicy<Context, Result> =
  | 'reconcile'
  | 'resend'
  | { verify(context: Context): Promise<SagaVerification<Result>> };

export interface SagaCompensation<
  Input,
  Result,
  Results = Record<string, unknown>,
> extends SagaCommandPolicy {
  onUnknown?: SagaUnknownPolicy<
    SagaContext<Input, Results> & { result: Result },
    void
  >;
  execute(
    context: SagaContext<Input, Results> & { result: Result },
  ): Promise<void>;
}

export interface SagaStep<
  Input,
  Result,
  Results = Record<string, unknown>,
> extends SagaCommandPolicy {
  name: string;
  onUnknown: SagaUnknownPolicy<SagaContext<Input, Results>, Result>;
  compensate?: SagaCompensation<Input, Result, Results>;
  when?(context: SagaContext<Input, Results>): boolean;

  execute(
    context: SagaContext<Input, Results> & { signalToken: string },
  ): Promise<Result | typeof WAIT_FOR_SIGNAL>;
}

export interface SagaDefinition<Input = unknown, Result = unknown> {
  name: string;
  version: number;
  retentionMs?: number;
  steps: readonly [SagaStep<Input, Result>, ...SagaStep<Input, Result>[]];
}

export function findDefinition(
  definitions: readonly SagaDefinition[],
  key: Pick<SagaDefinition, 'name' | 'version'>,
) {
  return definitions.find(
    ({ name, version }) => name === key.name && version === key.version,
  );
}

type StepOutput = readonly [name: string, result: unknown];

type SequenceSteps<
  Input,
  Steps extends readonly StepOutput[],
  Results = unknown,
> = Steps extends readonly [
  infer First extends StepOutput,
  ...infer Rest extends StepOutput[],
]
  ? readonly [
      SagaStep<Input, First[1], Results> & { name: First[0] },
      ...SequenceSteps<
        Input,
        Rest,
        Results & Partial<Record<First[0], First[1]>>
      >,
    ]
  : [];

export interface SagaSequence<
  Input,
  Steps extends readonly [StepOutput, ...StepOutput[]],
> extends Omit<SagaDefinition<Input>, 'steps'> {
  steps: SequenceSteps<Input, Steps>;
}

export class SagaRejectedError extends Error {}

export class SagaTransientError extends Error {}
