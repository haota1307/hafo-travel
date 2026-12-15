import {
  SAGA_STATUS,
  type SAGA_STEP_STATUS,
} from '@common/constants/enum/saga.enum';

export const terminalStatuses: readonly SagaInstance['status'][] = [
  SAGA_STATUS.SUCCEEDED,
  SAGA_STATUS.FAILED,
  SAGA_STATUS.COMPENSATED,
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
  status: Exclude<`${SAGA_STEP_STATUS}`, 'skipped' | 'waiting'>;
}

export interface SagaStepData extends CommandProgress {
  name: string;
  signalId?: string;
  signalTokenFingerprint?: string;
  status: `${SAGA_STEP_STATUS}`;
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

export interface SagaInstance {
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
  status: `${SAGA_STATUS}`;
  steps: SagaStepData[];
  signalTraces?: SagaSignalTrace[];
  result?: unknown;
}
