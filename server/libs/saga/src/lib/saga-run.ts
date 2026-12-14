export const terminalStatuses: readonly SagaRun['status'][] = [
  'succeeded',
  'failed',
  'compensated',
];

export interface SagaSignalTrace {
  step: string;
  signalId: string;
  status: 'succeeded' | 'rejected';
  fingerprint: string;
  reason: 'late' | 'conflict';
  receivedAt: number;
}

interface CommandProgress {
  attempts?: number;
  deadlineAt?: number;
  unknownReason?: 'response_lost' | 'signal_timeout' | 'lease_expired';
}

export interface SagaCompensationProgress extends CommandProgress {
  status:
    | 'pending'
    | 'running'
    | 'succeeded'
    | 'failed'
    | 'reconciling'
    | 'verifying';
}

export interface SagaStepProgress extends CommandProgress {
  name: string;
  signalId?: string;
  signalTokenFingerprint?: string;
  status: SagaCompensationProgress['status'] | 'skipped' | 'waiting';
  compensation?: SagaCompensationProgress;
  result?: unknown;
}

export interface SagaInterventionRequest {
  runId: string;
  step: string;
  revision: number;
  actor: string;
  reason: string;
}

export interface SagaIntervention extends Omit<
  SagaInterventionRequest,
  'runId'
> {
  at: number;
  action: 'retryCompensation' | 'confirm';
  direction: 'execute' | 'compensate';
  outcome?: 'succeeded' | 'failed';
}

export interface SagaRun {
  id: string;
  startScope?: string;
  inputFingerprint?: string;
  interventions?: SagaIntervention[];
  name: string;
  version: number;
  input: unknown;
  revision: number;
  expiresAt?: number;
  dueAt: number | null;
  status:
    | 'pending'
    | 'running'
    | 'waiting'
    | 'succeeded'
    | 'failed'
    | 'reconciling'
    | 'compensating'
    | 'compensated'
    | 'compensation_failed';
  steps: SagaStepProgress[];
  signalTraces?: SagaSignalTrace[];
  result?: unknown;
}
